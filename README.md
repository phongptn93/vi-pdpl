<div align="center">

# vi-pdpl

**Giữ hồ sơ bảo vệ dữ liệu cá nhân khớp với mã nguồn, theo pháp luật Việt Nam.**
Biết hệ thống lưu dữ liệu cá nhân gì, gửi đi đâu, pull request nào làm hồ sơ lỗi thời, và soạn sẵn bản nháp theo đúng biểu mẫu của Nghị định 356/2025/NĐ-CP (đã áp sửa đổi của Nghị định 392/2026/NĐ-CP).

![Node](https://img.shields.io/badge/node-%E2%89%A518.17-339933)
![Phụ thuộc](https://img.shields.io/badge/ph%E1%BB%A5%20thu%E1%BB%99c-0-blue)
![Kho luật](https://img.shields.io/badge/kho%20lu%E1%BA%ADt-217%20m%E1%BB%A5c%20%C2%B7%209%20m%E1%BA%ABu-orange)
[![Giấy phép](https://img.shields.io/badge/gi%E1%BA%A5y%20ph%C3%A9p-MIT-green)](LICENSE)

[Bắt đầu](#bắt-đầu) · [Quy trình](#quy-trình-đề-xuất) · [Lệnh](#lệnh) · [CI](#chặn-ở-pull-request) · [Kho luật](#kho-điều-khoản) · [Văn bản mới](#theo-dõi-văn-bản-mới) · [Giới hạn](#giới-hạn)

<br>

<img src="docs/demo.svg" alt="vi-pdpl diff chặn pull request vì có OpenAI và dữ liệu vị trí mới; vi-pdpl ai-trace chỉ ra SupportBot.cs ghép họ tên, số điện thoại vào lệnh gọi AI mà không che" width="800">

<sub>Kết quả chạy thật trên <a href="examples/saas-mau">examples/saas-mau</a> · dựng lại bằng <code>npm run demo</code></sub>

</div>

## Vì sao

Từ 01/01/2026, Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định 356/2025/NĐ-CP thay Nghị định 13/2023/NĐ-CP; từ 15/11/2026, Nghị định 392/2026/NĐ-CP sửa thủ tục nộp và thẩm định hồ sơ; Nghị định 330/2026/NĐ-CP quy định xử phạt. Với một đơn vị làm phần mềm, ba nghĩa vụ sau gắn trực tiếp với mã nguồn:

| Nghĩa vụ | Căn cứ | Không làm thì |
|---|---|---|
| Lập hồ sơ đánh giá tác động xử lý dữ liệu (Mẫu 10), nộp trong 60 ngày kể từ khi bắt đầu xử lý; cơ quan thẩm định trong 11 ngày làm việc | Luật 91 Điều 21; NĐ 356 Điều 19 (sửa đổi bởi NĐ 392) | NĐ 330/2026 Điều 55 |
| Dùng nền tảng ở nước ngoài để xử lý dữ liệu thu thập tại Việt Nam (gọi API AI, lưu đám mây…) là **chuyển dữ liệu xuyên biên giới**: lập hồ sơ Mẫu 09 | Luật 91 Điều 20 khoản 1 điểm c; NĐ 356 Điều 18 (sửa đổi bởi NĐ 392) | Tối đa 5% doanh thu năm trước (Luật 91 Điều 8 khoản 4); NĐ 330 Điều 56 |
| Cập nhật hồ sơ khi phát sinh bên xử lý, bên thứ ba hoặc mục đích mới | NĐ 356 Điều 20 (sửa đổi bởi NĐ 392/2026) | NĐ 330 Điều 55 |

Bên xử lý mới trong phần mềm thường đến từ một pull request thêm adapter OpenAI, Gemini hay WhatsApp. Người viết hồ sơ không đọc pull request, người viết pull request không đọc hồ sơ. Hồ sơ lỗi thời mà không ai biết.

vi-pdpl đọc mã nguồn để trả lời những câu hồ sơ hỏi, rồi chặn ở pull request khi câu trả lời thay đổi. Mọi trích dẫn pháp lý lấy từ kho nguyên văn có nguồn Công báo, không lấy từ trí nhớ của mô hình.

## Tính năng

| Việc | Lệnh | Kết quả |
|---|---|---|
| **Báo cáo tổng hợp** | `audit` | Chạy một lần các phân tích bên dưới, gom thành danh sách việc cần làm theo mức ưu tiên, mỗi việc kèm bằng chứng, căn cứ trong kho và **mức phạt tham chiếu theo NĐ 330/2026**; liệt kê hồ sơ phải làm (Mẫu 09, Mẫu 10) và điều công cụ không thấy |
| **Lập danh mục dữ liệu** | `inventory` | Bảng, cột chứa dữ liệu cá nhân; mức cơ bản / nhạy cảm gắn đúng khoản của NĐ 356 Điều 3 và điểm của Điều 4; độ tin cậy từng dòng |
| **Tìm chỗ thu thập** | `collect` | Màn hình nào có ô nhập dữ liệu cá nhân, chỗ nào mở camera, lấy vị trí, cho tải tệp lên |
| **Tìm luồng ra ngoài** | `flows` | Dịch vụ bên ngoài được gọi (41 nhà cung cấp: AI, nhắn tin, lưu trữ, giám sát), nơi xử lý, có phải chuyển xuyên biên giới không; thêm **vùng hạ tầng** đọc từ cấu hình triển khai (Google Cloud, Azure, AWS) và máy chủ SMTP trong cấu hình |
| **Khoanh vùng dữ liệu gửi AI** | `ai-trace` | Điểm gọi AI, lần ngược qua interface tới chỗ ghép dữ liệu, định danh mang dáng dữ liệu cá nhân, hàm che dữ liệu thật ra che gì |
| **Kiểm quyền xóa, thời hạn lưu** | `retention` | Bảng nào chỉ xóa mềm (`IsDeleted`), bảng nào không thấy xóa, bảng nào có job dọn theo thời hạn; cài đặt thời hạn lưu; có chỗ nhận yêu cầu xóa của chủ thể không. Kết quả tự chèn vào Mẫu 10 mục 5, 6 |
| **Soạn hồ sơ** | `declare` → `dpia` | Bản nháp theo **đúng bố cục Mẫu 10 / Mẫu 09**, nhãn nguyên văn Công báo; tự tích ô loại dữ liệu kèm cột làm bằng chứng; thư gửi hồ sơ Mẫu 02a / 01a |
| **Xuất Word để nộp** | `dpia … --out hs.docx` | Tệp .docx đúng thể thức NĐ 30/2020: A4, Times New Roman 13, quốc hiệu, tiêu ngữ, kính gửi, khối ký; ô còn trống tô vàng; không cần Word hay gói nào để tạo |
| **Chặn ở pull request** | `snapshot` → `diff` | Báo khi có bên xử lý mới ở nước ngoài, loại dữ liệu nhạy cảm mới, điểm thu thập nhạy cảm mới; nhận ra bảng đổi tên |
| **Rà hồ sơ có sẵn** | `check-doc` | Đọc .docx / .md: thiếu nội dung nào của Điều 18 / 19, lệch mã nguồn chỗ nào, còn dẫn Nghị định 13 không, quá 6 tháng chưa cập nhật không |
| **Xử lý sự cố** | `incident` | Việc phải làm theo vai trò và loại dữ liệu, đếm ngược 72 giờ, nội dung bắt buộc, bản nháp Mẫu 08 |
| **Tra luật** | `law` | Nguyên văn điều khoản, nguồn, ngày đối chiếu; tự dùng bản đang hiệu lực và cảnh báo khoản đã bị sửa đổi |
| **Theo dõi văn bản mới** | `law --status` | Danh mục văn bản trong kho, lần tra văn bản mới gần nhất, nhắc khi quá hạn |

## Bắt đầu

Cần Node ≥ 18.17. Không cài gói nào khác.

### Claude Code

```text
/plugin marketplace add phongptn93/vi-pdpl
/plugin install vi-pdpl@vi-pdpl
```

Sau đó hỏi bằng lời: *"hệ thống mình lưu dữ liệu cá nhân gì"*, *"gọi OpenAI có phải làm hồ sơ không"*, *"PR này có gì phải khai không"*, *"bị lộ dữ liệu lúc 9 giờ sáng nay, phải làm gì"*. Skill chọn lệnh, chạy, đọc lại kết quả và chỉ trích dẫn qua kho luật.

### CLI

```bash
npx github:phongptn93/vi-pdpl inventory ./src
# hoặc cài toàn cục
npm install -g github:phongptn93/vi-pdpl
vi-pdpl law --search "xuyên biên giới"
```

Chạy thử trên dự án mẫu đi kèm:

```bash
vi-pdpl inventory examples/saas-mau
vi-pdpl collect   examples/saas-mau/web
vi-pdpl ai-trace  examples/saas-mau
vi-pdpl retention examples/saas-mau
vi-pdpl diff      examples/saas-mau --baseline examples/baseline-goc.json
```

## Quy trình đề xuất

1. **Lập danh mục.** `inventory <backend>`, `collect <frontend>`, `flows <backend>`, `retention <backend>`. Đọc lại các dòng tin cậy trung bình / thấp.
2. **Khai phần mã nguồn không biết.** `declare <backend>` tạo `.vi-pdpl/khai-bao.json`: tên tổ chức, người phụ trách, mục đích, cơ sở xử lý, thời hạn lưu, dữ liệu gửi cho từng bên nhận. Chạy lại không ghi đè phần đã điền.
3. **Soạn hồ sơ.** `dpia <backend> --frontend <frontend> --type processing --cover-letter --out ho-so.docx` cho Mẫu 02a + Mẫu 10; `--type transfer` cho Mẫu 01a + Mẫu 09. Người phụ trách điền các ô tô vàng `[CẦN BỔ SUNG]`, ký, rồi chạy `check-doc` trên bản cuối.
4. **Chốt baseline.** `snapshot <backend> --frontend <frontend>`, commit `.vi-pdpl/baseline.json`.
5. **Chặn ở pull request.** `diff --fail-on update` trong pipeline. Pull request có thay đổi phải khai thì đỏ; ghi vào sổ thay đổi của hồ sơ, chạy lại `snapshot` trong chính pull request đó.
6. **Mỗi 6 tháng** (NĐ 356 Điều 20): `diff` với baseline của lần nộp trước để có danh sách thay đổi cho Mẫu 03a.

## Lệnh

| Lệnh | Bí danh | Tùy chọn chính |
|---|---|---|
| `audit <dir>` | `tong-hop` | `--frontend <dir>`, `--internal …`, `--out bao-cao.md\|.docx`, `--format text\|md\|json` |
| `inventory <dir>` | `danh-muc` | `--format text\|md\|json` |
| `collect <dir>` | `thu-thap` | |
| `flows <dir>` | `luong` | `--internal congty.vn,cty.com.vn` (tên miền nội bộ, không tính là bên ngoài) |
| `ai-trace <dir>` | `goi-ai` | `--depth 3` (số tầng lần ngược) |
| `retention <dir>` | `luu-tru` | `--format text\|md\|json` |
| `declare <dir>` | `khai-bao` | `--out f.json`, `--snapshot f.json` |
| `dpia <dir>` | `ho-so` | `--type processing\|transfer`, `--frontend <dir>`, `--declaration f.json`, `--cover-letter`, `--final` (bản nộp: ô trống thành dòng chấm, bỏ chữ do máy thêm), `--layout form\|articles`, `--out hs.docx\|hs.md` |
| `check-doc <file>` | `kiem-ho-so` | `--source <dir>` hoặc `--snapshot f.json` (đối chiếu với mã nguồn), `--type` |
| `snapshot <dir>` | `chup` | `--frontend <dir>`, `--internal …`, `--out f.json` |
| `diff <dir>` | `so-sanh` | `--baseline f.json`, `--current f.json`, `--fail-on update\|review`, `--declaration f.json` |
| `incident` | `su-co` | `--role controller\|joint\|processor\|third-party`, `--detected-at "dd/mm/yyyy hh:mm"`, `--data location,biometric,financial`, `--act`, `--affected`, `--impact`, `--measures`, `--declaration`, `--out mau08.docx` |
| `scan <path…>` | `quet` | `--ignore PD04,0900000000` |
| `law [key]` | `luat` | `--search "<từ khóa>"`, `--status` (tình trạng kho), `--fail-stale` (mã thoát 1 khi quá hạn tra văn bản mới), `--sources` (danh mục văn bản dạng JSON) |
| `explain <rule>` | `giai-thich` | Giải thích một quy tắc của `scan` (vd `PD01`) |

**Kiểu in.** Chạy trực tiếp trên terminal: gọn, có màu. Chuyển hướng ra tệp hay chạy trong CI: Markdown, dán được vào bình luận pull request. Chọn tay bằng `--format text|md|json`. Tắt màu: `NO_COLOR=1`.

**Mã thoát** để dùng trong CI: `diff` trả 1 khi có thay đổi đạt mức `--fail-on`; `check-doc` khi hồ sơ thiếu mục hoặc lệch mã nguồn; `scan` khi có lỗi; `law --status --fail-stale` khi quá hạn tra văn bản mới.

### Quy ước đặt tên

Tên lệnh, cờ và giá trị **chuẩn là tiếng Anh**: theo thói quen CLI (git, npm), dễ đọc trong script CI, và khớp thuật ngữ quốc tế trùng nghĩa với luật Việt Nam (đánh giá tác động = DPIA; bên kiểm soát / bên xử lý = controller / processor). Tên tiếng Việt không dấu vẫn chạy như **bí danh**: `vi-pdpl ho-so . --loai xu-ly` cho đúng kết quả của `vi-pdpl dpia . --type processing`.

| Giá trị chuẩn | Bí danh | Nghĩa |
|---|---|---|
| `--type processing` · `transfer` | `xu-ly` · `xuyen-bien-gioi` | Hồ sơ xử lý (Mẫu 10) · chuyển xuyên biên giới (Mẫu 09) |
| `--role controller` · `joint` · `processor` · `third-party` | `kiem-soat` · `kiem-soat-va-xu-ly` · `xu-ly` · `ben-thu-ba` | Vai trò theo Luật 91 Điều 2 |
| `--data location` · `biometric` · `financial` | `vi-tri` · `sinh-trac` · `tai-chinh` | Loại dữ liệu có nghĩa vụ riêng khi có sự cố |
| `--fail-on update` · `review` | `can-cap-nhat` · `can-xem` | Mức chặn pull request |

Nội dung in ra, hồ sơ, tên tệp `.vi-pdpl/khai-bao.json` và các khóa JSON giữ tiếng Việt: người đọc và cơ quan nhận hồ sơ dùng tiếng Việt, và đổi khóa sẽ làm hỏng baseline đã commit. Bảng tên nằm ở một nơi duy nhất, [`src/cli-names.js`](src/cli-names.js), có test chặn trùng tên và chặn README lệch với CLI.

## Chặn ở pull request

**Azure Pipelines:** mẫu có sẵn ở [`templates/azure-pipelines-vi-pdpl.yml`](templates/azure-pipelines-vi-pdpl.yml).

**GitHub Actions:**

```yaml
- uses: actions/setup-node@v4
  with: { node-version: 20 }
- run: npx --yes github:phongptn93/vi-pdpl diff . --frontend web --internal congty.vn --fail-on update
```

Mức `update` gồm: bên xử lý / bên thứ ba mới ở nước ngoài hoặc tùy vùng, loại dữ liệu nhạy cảm mới. Trường hợp phải cập nhật trong 10 ngày (NĐ 356 Điều 20 khoản 2) là thay đổi về tổ chức, ngành nghề; mã nguồn không thấy được nên công cụ không báo.

## Tệp vi-pdpl ghi vào repo của bạn

| Tệp | Nội dung | Lưu ý |
|---|---|---|
| `.vi-pdpl/baseline.json` | Danh sách bảng / cột dữ liệu cá nhân, dịch vụ bên ngoài, điểm thu thập. Không chứa giá trị dữ liệu | Commit vào repo |
| `.vi-pdpl/khai-bao.json` | Thông tin tổ chức, người phụ trách, mục đích, dữ liệu gửi cho từng bên nhận | Có thông tin liên hệ; không ghi mật khẩu, khóa API vào đây |

vi-pdpl không gửi gì ra mạng. Lệnh `scan` che giá trị tìm được (`07••••••••34`) trước khi in.

## Hỗ trợ

| Lớp | Đọc được |
|---|---|
| Mô hình dữ liệu | C# EF Core (entity + `ToTable` / `Ignore` trong mapping), SQL `CREATE TABLE`, Prisma, TypeORM, JPA / Hibernate, Django, SQLAlchemy |
| Giao diện | Angular (template, `FormGroup` / `FormBuilder`, metadata dialog), React / Vue / HTML qua `name=`, `v-model`; camera, định vị, sinh trắc, tải tệp |
| Gọi AI | Tên miền 12 nhà cung cấp LLM, SDK OpenAI / Anthropic / Gemini / Semantic Kernel / LangChain; ảnh, PDF trong request; lần ngược C#, TS, Java, Python, Go |
| Hồ sơ | .docx (tự đọc ZIP, không cần thư viện), .md, .txt, .html. PDF: chuyển sang chữ trước |

## Kho điều khoản

`src/law/*.json` là nguồn duy nhất cho mọi trích dẫn: nguyên văn chép từ Công báo, mỗi mục ghi nguồn, ngày đối chiếu và cách kiểm (`kiemTra`). Test chặn mục thiếu nguyên văn, nguồn hoặc ngày đối chiếu, và chặn mọi trích dẫn tới mục không có trong kho.

| Văn bản | Có trong kho | Nguồn | Cách kiểm |
|---|---|---|---|
| Luật 91/2025/QH15 | 39/39 điều | Công báo số 971–972 | Trích máy từ PDF có lớp chữ, so từng chữ với bản thứ hai |
| Nghị định 356/2025/NĐ-CP | 42/42 điều + 9 mẫu biểu | Công báo số 18 ngày 18/01/2026 | Trích máy. Mẫu 01a, 01b, 02a, 02b, 03a, 03b, 08, 09, 10 dựng thành cấu trúc ở `src/law/mau/`, nhãn kiểm hai chiều với văn bản gốc |
| Nghị định 392/2026/NĐ-CP | Điều 42–49 (phần sửa NĐ 356) | Công báo số 566 ngày 30/10/2026 | Trích máy, đối chiếu ba cách. Các điều còn lại sửa nghị định khác, ngoài phạm vi |
| Nghị định 330/2026/NĐ-CP | 52/82 điều: Chương I (1–8), phần dữ liệu cá nhân (39–79), thi hành (80–82) | Bản PDF scan có chữ ký trên xaydungchinhsach.chinhphu.vn | Chép từ ảnh trang, soát lần hai độc lập. Điều 9–38 (an ninh mạng) ngoài phạm vi |

Lỗi in của bản gốc được giữ nguyên: "Webstie" ở Mẫu 09 / 10, hai ô lặp ở mục 3.2 Mẫu 10 (công cụ không đếm trùng).

### Văn bản sửa đổi

NĐ 392/2026 sửa NĐ 356 Điều 17, 18, 19, 20, 25, 26 từ 15/11/2026: nộp hồ sơ cho cơ quan thuộc Bộ Công an (hồ sơ đánh giá tác động xử lý qua Cổng dịch vụ công quốc gia), thẩm định trong 11 ngày làm việc, Công an tỉnh cùng thẩm định; không thay mẫu biểu. [`src/law/sua-doi.json`](src/law/sua-doi.json) ghi khoản nào bị văn bản nào sửa, từ ngày nào:

- Trích một khoản đã bị thay ⇒ dùng bản đang hiệu lực, ghi "sửa đổi bởi NĐ 392".
- Mục gộp nhiều khoản mà chỉ một khoản bị sửa ⇒ giữ mục, ghi "sửa một phần", in kèm khoản mới, không đánh rơi các khoản còn hiệu lực.
- Hồ sơ đã tiếp nhận trước 15/11/2026 vẫn theo NĐ 356 bản gốc (NĐ 392 Điều 49 khoản 3).

```text
$ vi-pdpl law ND356.dgtd-xu-ly.noi-nop-thoi-han
Nghị định 356/2025/NĐ-CP, Điều 19, khoản 1, 4, 5, 6 — …
⚠ Điều 19, khoản 4 đã được sửa đổi từ 2026-11-15 theo Nghị định 392/2026/NĐ-CP, Điều 44
  Bản đang hiệu lực (ND356-392.dgtd-xu-ly.noi-nop): 4. Hồ sơ đánh giá tác động …
```

### Theo dõi văn bản mới

Công cụ không tự biết khi có nghị định hay thông tư mới; lần tìm hiểu đầu tiên đã sót đúng NĐ 392. Ba lớp chặn:

| Lớp | Làm gì |
|---|---|
| [`src/law/van-ban.json`](src/law/van-ban.json) | Danh mục văn bản (số hiệu, ban hành, hiệu lực, trạng thái, kho có gì) và **lần tra văn bản mới gần nhất**; hạn tra lại 30 ngày. Quá hạn ⇒ mọi báo cáo có dòng cảnh báo |
| Skill | Quá hạn ⇒ tra web văn bản ban hành sau lần tra gần nhất, trước khi soạn hồ sơ hay trả lời về luật; thấy văn bản kho chưa có thì báo ngay đầu câu trả lời. Không dùng bài báo thay nguyên văn, không tự sửa kho |
| Workflow [`law-freshness`](.github/workflows/law-freshness.yml) | Ngày 1 hằng tháng; quá hạn ⇒ mở issue nhắc (không mở trùng) |

```text
$ vi-pdpl law --status
Danh mục văn bản
  91/2025/QH15       còn hiệu lực               hiệu lực 2026-01-01 · kho: toàn văn
  356/2025/NĐ-CP     còn hiệu lực, đã sửa đổi   hiệu lực 2026-01-01 · kho: toàn văn
  330/2026/NĐ-CP     còn hiệu lực               hiệu lực 2026-08-19 · kho: một phần
  392/2026/NĐ-CP     còn hiệu lực               hiệu lực 2026-11-15 · kho: một phần
  13/2023/NĐ-CP      hết hiệu lực               hiệu lực 2023-07-01 → 2026-01-01 · kho: không có

✓ Tra văn bản mới gần nhất: 2026-12-09 (0 ngày trước, hạn tra lại 30 ngày)
```

Có văn bản mới: chép nguyên văn từ Công báo vào `src/law/`, khoản sửa đổi ghi vào `sua-doi.json` (không sửa mục cũ), thêm vào danh mục `van-ban.json`, rồi ghi ngày tra vào `traVanBanMoi`, kể cả khi không thấy gì.

## Độ chính xác

Bộ phân loại dựa trên tên cột, tên trường và mô tả trong mã. Mỗi kết quả có độ tin cậy `cao` / `trung-binh` / `thap`. Những báo nhầm đã gặp trên mã thật và đã có test chặn:

| Tên trong mã | Bị hiểu nhầm thành | Thật ra |
|---|---|---|
| `SoLuong`, `luong` | lương | số lượng |
| `MachineHealth`, `HealthCheckUrl` | sức khỏe | trạng thái máy |
| `Fingerprint`, `FingerprintHash` | sinh trắc | dấu vết tệp |
| `AiRiskClass` | mống mắt ("iris") | phân loại rủi ro |
| `Race` | chủng tộc | race condition |
| `UserGroup.Name` | họ tên | tên nhóm |

`check-doc` bỏ tiêu đề chép nguyên văn luật, chữ in sẵn của mẫu và dòng `[CẦN BỔ SUNG]` trước khi chấm, để một bản nháp chưa điền không được tính là "đủ mục".

## Giới hạn

- **Không kết luận "đã tuân thủ".** Tuân thủ còn phụ thuộc hợp đồng, quy trình, việc xin đồng ý trên thực tế và hồ sơ đã nộp. Công cụ chỉ nói "chưa thấy", "cần xác nhận".
- **Không biết dữ liệu lúc chạy.** `ai-trace` khoanh vùng mã cần đọc; người dùng gõ gì vào chat, tải ảnh gì lên thì chỉ log thật mới cho biết.
- **`retention` chỉ thấy mã trong repo.** Job dọn chạy bằng SQL Agent, script vận hành ngoài repo, chính sách sao lưu thì máy không thấy; "không thấy xóa" là "không thấy trong mã", cần người phụ trách xác nhận.
- **Vùng hạ tầng và SMTP chỉ đọc cấu hình trong repo.** Biến môi trường của máy chủ thật và máy chủ thư do từng tenant nhập trong cơ sở dữ liệu thì không thấy; công cụ báo "có gửi email nhưng không thấy máy chủ SMTP" để hỏi vận hành.
- **Mức phạt của `audit` là mức trong văn bản, không phải kết luận vi phạm.** Phạt theo % doanh thu chỉ áp khi vừa thiếu hồ sơ chuyển dữ liệu vừa xảy ra lộ, mất (NĐ 330 Điều 56 khoản 3). Nguyên tắc cộng dồn nhiều hành vi chưa có trong kho.
- **Mọi phân loại là gợi ý theo tên.** Cột `CustomerName` của doanh nghiệp không phải họ tên cá nhân; người phụ trách xác nhận từng dòng.
- **Nơi xử lý của nhà cung cấp** lấy theo công bố chung; dịch vụ "tùy vùng" (Azure, GCP, AWS) phải ghi vùng thực tế.
- **Kho luật dừng ở lần tra văn bản mới gần nhất.** Công cụ nhắc khi quá hạn và skill tra web, nhưng không tự cập nhật kho: văn bản mới phải được người chép nguyên văn từ Công báo vào kho.

## Miễn trừ trách nhiệm

vi-pdpl là công cụ hỗ trợ rà soát kỹ thuật, **không phải tư vấn pháp lý** và không thay thế ý kiến của luật sư hoặc cơ quan có thẩm quyền. Bản nháp hồ sơ phải được người có trách nhiệm kiểm tra trước khi nộp. Tác giả không chịu trách nhiệm về quyết định đưa ra dựa trên kết quả của công cụ.

## Phát triển

```bash
npm test          # node:test, không phụ thuộc
npm run demo      # dựng lại docs/demo.svg từ kết quả chạy thật
```

| Thư mục | Nội dung |
|---|---|
| `src/law/` | Kho điều khoản và biểu mẫu (JSON), `index.js` nạp, tra cứu và áp văn bản sửa đổi |
| `src/law/sua-doi.json`, `src/law/van-ban.json` | Bảng sửa đổi (khoản cũ → mới, ngày hiệu lực) và danh mục văn bản + lần tra văn bản mới |
| `.github/workflows/law-freshness.yml` | Nhắc tra văn bản mới hằng tháng |
| `src/cli-names.js` | Tên lệnh, cờ, giá trị chuẩn và bí danh |
| `src/inventory.js`, `src/orm.js` | Bộ phân loại cột (nguồn duy nhất) và các bộ đọc mô hình dữ liệu |
| `src/providers.js` | Danh mục nhà cung cấp dịch vụ bên ngoài |
| `src/mau.js`, `src/forms.js` | In Mẫu 09 / 10 và các mẫu dạng phẳng |
| `src/term.js` | Kiểu in cho terminal |
| `skills/vi-pdpl/SKILL.md` | Hướng dẫn cho agent |
| `docs/PHAN-TICH.md` | Thiết kế, quyết định, rủi ro |

Thêm nhà cung cấp hoặc quy tắc phân loại: sửa đúng tệp nguồn duy nhất, thêm test cho cả ca đúng lẫn ca dễ báo nhầm. Thêm lệnh hay cờ: khai tên chuẩn tiếng Anh và bí danh tiếng Việt trong `src/cli-names.js`. Thêm điều khoản: chép nguyên văn từ Công báo, điền `nguon`, `doiChieu`, `kiemTra`; không điền số điều theo trí nhớ. Văn bản sửa đổi: ghi vào `sua-doi.json`, không sửa mục cũ. Quy ước cho agent ở [AGENTS.md](AGENTS.md); lịch sử phiên bản ở [CHANGELOG.md](CHANGELOG.md).

## Giấy phép

Mã nguồn: [MIT](LICENSE) © 2026 Phong Pham.

Nguyên văn văn bản quy phạm pháp luật và biểu mẫu trong `src/law/` được trích từ Công báo nước Cộng hòa xã hội chủ nghĩa Việt Nam; văn bản quy phạm pháp luật không thuộc đối tượng bảo hộ quyền tác giả. Xem ghi chú trong [LICENSE](LICENSE).
