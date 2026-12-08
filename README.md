<div align="center">

# vi-pdpl

**Giữ hồ sơ bảo vệ dữ liệu cá nhân khớp với mã nguồn, theo pháp luật Việt Nam.**
Biết hệ thống lưu dữ liệu cá nhân gì, gửi đi đâu, PR nào làm hồ sơ lỗi thời, và soạn sẵn bản nháp theo đúng biểu mẫu của Nghị định 356/2025/NĐ-CP.

![Node](https://img.shields.io/badge/node-%E2%89%A518.17-339933)
![Phụ thuộc](https://img.shields.io/badge/ph%E1%BB%A5%20thu%E1%BB%99c-0-blue)
![Kho luật](https://img.shields.io/badge/kho%20lu%E1%BA%ADt-94%20m%E1%BB%A5c%20%C2%B7%209%20m%E1%BA%ABu-orange)
[![Giấy phép](https://img.shields.io/badge/gi%E1%BA%A5y%20ph%C3%A9p-MIT-green)](LICENSE)

[Bắt đầu](#bắt-đầu) · [Quy trình](#quy-trình-đề-xuất) · [Lệnh](#lệnh) · [CI](#chặn-ở-pull-request) · [Kho luật](#kho-điều-khoản) · [Giới hạn](#giới-hạn)

</div>

```text
$ vi-pdpl diff examples/saas-mau --baseline examples/baseline-goc.json --fail-on can-cap-nhat

| Mức                              | Thay đổi                                                        | Căn cứ                                   |
|----------------------------------|-----------------------------------------------------------------|------------------------------------------|
| 🔴 Phải đưa vào lần cập nhật hồ sơ | Thêm bên xử lý / bên thứ ba: OpenAI API (Hoa Kỳ)                | NĐ 356 Điều 20; Luật 91 Điều 20 khoản 1  |
| 🔴 Phải đưa vào lần cập nhật hồ sơ | Loại dữ liệu nhạy cảm mới (điểm h: vị trí): Device.Latitude, …  | NĐ 356 Điều 4; Điều 19 khoản 3           |
| ⚪ Ghi nhận                        | Bảng mới chứa dữ liệu cá nhân: Device                           | NĐ 356 Điều 19 khoản 3                   |
exit 1

$ vi-pdpl goi-ai examples/saas-mau
| Tệp                   | Định danh                       | Loại                          |
| Api/Ai/SupportBot.cs  | `FullName`:6, `PhoneNumber`:6   | Họ tên, Liên lạc (điện thoại) |
Kết luận máy: 🔴 không thấy bước che dữ liệu cá nhân nào trên đường gửi tới AI.
```

## Vì sao

Từ 01/01/2026, Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định 356/2025/NĐ-CP thay Nghị định 13/2023/NĐ-CP. Với một đơn vị làm phần mềm, ba nghĩa vụ sau gắn trực tiếp với mã nguồn:

| Nghĩa vụ | Căn cứ | Không làm thì |
|---|---|---|
| Lập hồ sơ đánh giá tác động xử lý dữ liệu (Mẫu 10), nộp trong 60 ngày kể từ khi bắt đầu xử lý | Luật 91 Điều 21; NĐ 356 Điều 19 | NĐ 330/2026 Điều 55 |
| Dùng nền tảng ở nước ngoài để xử lý dữ liệu thu thập tại Việt Nam (gọi API AI, lưu đám mây…) là **chuyển dữ liệu xuyên biên giới**: lập hồ sơ Mẫu 09 | Luật 91 Điều 20 khoản 1 điểm c; NĐ 356 Điều 18 | Tối đa 5% doanh thu năm trước (Luật 91 Điều 8 khoản 4); NĐ 330 Điều 56 |
| Cập nhật hồ sơ khi phát sinh bên xử lý, bên thứ ba hoặc mục đích mới | NĐ 356 Điều 20 | NĐ 330 Điều 55 |

Bên xử lý mới trong phần mềm thường đến từ một pull request thêm adapter OpenAI, Gemini hay WhatsApp. Người viết hồ sơ không đọc pull request, người viết pull request không đọc hồ sơ. Hồ sơ lỗi thời mà không ai biết.

vi-pdpl đọc mã nguồn để trả lời những câu hồ sơ hỏi, rồi chặn ở pull request khi câu trả lời thay đổi. Mọi trích dẫn pháp lý lấy từ kho nguyên văn có nguồn Công báo, không lấy từ trí nhớ của mô hình.

## Tính năng

| Việc | Lệnh | Kết quả |
|---|---|---|
| **Lập danh mục dữ liệu** | `inventory` | Bảng, cột chứa dữ liệu cá nhân; mức cơ bản / nhạy cảm gắn đúng khoản của NĐ 356 Điều 3 và điểm của Điều 4; độ tin cậy từng dòng |
| **Tìm chỗ thu thập** | `thu-thap` | Màn hình nào có ô nhập dữ liệu cá nhân, chỗ nào mở camera, lấy vị trí, cho tải tệp lên |
| **Tìm luồng ra ngoài** | `flows` | Dịch vụ bên ngoài được gọi (41 nhà cung cấp: AI, nhắn tin, lưu trữ, giám sát), nơi xử lý, có phải chuyển xuyên biên giới không |
| **Khoanh vùng dữ liệu gửi AI** | `goi-ai` | Điểm gọi AI, lần ngược qua interface tới chỗ ghép dữ liệu, định danh mang dáng dữ liệu cá nhân, hàm che dữ liệu thật ra che gì |
| **Soạn hồ sơ** | `khai-bao` → `ho-so` | Bản nháp theo **đúng bố cục Mẫu 10 / Mẫu 09**, nhãn nguyên văn Công báo; tự tích ô loại dữ liệu kèm cột làm bằng chứng; thư gửi hồ sơ Mẫu 02a / 01a |
| **Chặn ở PR** | `snapshot` → `diff` | Báo khi có bên xử lý mới ở nước ngoài, loại dữ liệu nhạy cảm mới, điểm thu thập nhạy cảm mới; nhận ra bảng đổi tên |
| **Rà hồ sơ có sẵn** | `check-doc` | Đọc .docx / .md: thiếu nội dung nào của Điều 18 / 19, lệch mã nguồn chỗ nào, còn dẫn Nghị định 13 không, quá 6 tháng chưa cập nhật không |
| **Xử lý sự cố** | `su-co` | Việc phải làm theo vai trò và loại dữ liệu, đếm ngược 72 giờ, nội dung bắt buộc, bản nháp Mẫu 08 |
| **Tra luật** | `law` | Nguyên văn điều khoản, nguồn, ngày đối chiếu |

## Bắt đầu

Cần Node ≥ 18.17. Không cài gói nào khác.

### Claude Code

```text
/plugin marketplace add phongptn93/vi-pdpl
/plugin install vi-pdpl@vi-pdpl
```

Dùng bản trên máy: `/plugin marketplace add E:\đường-dẫn\vi-pdpl`.

Sau đó hỏi bằng lời: *"hệ thống mình lưu dữ liệu cá nhân gì"*, *"gọi OpenAI có phải làm hồ sơ không"*, *"PR này có gì phải khai không"*, *"bị lộ dữ liệu lúc 9 giờ sáng nay, phải làm gì"*. Skill chọn lệnh, chạy, đọc lại kết quả và chỉ trích dẫn qua kho luật.

### CLI

```bash
npx github:phongptn93/vi-pdpl inventory ./src
# hoặc
npm install -g github:phongptn93/vi-pdpl
vi-pdpl law --tim "xuyên biên giới"
```

Chạy thử trên dự án mẫu đi kèm:

```bash
node bin/vi-pdpl.js inventory examples/saas-mau
node bin/vi-pdpl.js thu-thap examples/saas-mau/web
node bin/vi-pdpl.js goi-ai examples/saas-mau
node bin/vi-pdpl.js diff examples/saas-mau --baseline examples/baseline-goc.json
```

## Quy trình đề xuất

1. **Lập danh mục.** `inventory <backend>`, `thu-thap <frontend>`, `flows <backend>`. Đọc lại các dòng tin cậy trung bình / thấp.
2. **Khai phần mã nguồn không biết.** `khai-bao <backend>` tạo `.vi-pdpl/khai-bao.json`: tên tổ chức, người phụ trách, mục đích, cơ sở xử lý, thời hạn lưu, dữ liệu gửi cho từng bên nhận. Chạy lại không ghi đè phần đã điền.
3. **Soạn hồ sơ.** `ho-so <backend> --giao-dien <frontend> --loai xu-ly --thong-bao-nop` cho Mẫu 10 + 02a; `--loai xuyen-bien-gioi` cho Mẫu 09 + 01a. Người phụ trách hoàn thiện các ô `[CẦN BỔ SUNG]`, rồi `check-doc` bản cuối.
4. **Chốt baseline.** `snapshot <backend> --giao-dien <frontend>`, commit `.vi-pdpl/baseline.json`.
5. **Chặn ở PR.** `diff --fail-on can-cap-nhat` trong pipeline. PR có thay đổi phải khai thì đỏ; ghi vào sổ thay đổi của hồ sơ, chạy lại `snapshot` trong chính PR đó.
6. **Mỗi 6 tháng** (NĐ 356 Điều 20): `diff` với baseline của lần nộp trước để có danh sách thay đổi cho Mẫu 03a.

## Lệnh

| Lệnh | Tùy chọn chính |
|---|---|
| `inventory <thư-mục>` | `--format json` |
| `thu-thap <thư-mục-giao-diện>` | `--format json` |
| `flows <thư-mục>` | `--noi-bo congty.vn,cty.com.vn` (tên miền nội bộ, không tính là bên ngoài) |
| `goi-ai <thư-mục>` | `--sau 3` (số tầng lần ngược) |
| `khai-bao <thư-mục>` | `--out f.json`, `--snapshot f.json` |
| `ho-so <thư-mục>` | `--loai xu-ly\|xuyen-bien-gioi`, `--giao-dien <thư-mục>`, `--khai-bao f.json`, `--thong-bao-nop`, `--dang noi-dung` (in theo điểm luật thay cho bố cục mẫu) |
| `snapshot <thư-mục>` | `--giao-dien <thư-mục>`, `--noi-bo …`, `--out f.json` |
| `diff <thư-mục>` | `--baseline f.json`, `--current f.json`, `--fail-on can-cap-nhat\|can-xem`, `--khai-bao f.json` |
| `check-doc <hồ-sơ.docx\|.md>` | `--nguon <thư-mục>` hoặc `--snapshot f.json` (đối chiếu với mã nguồn), `--loai` |
| `su-co` | `--vai-tro kiem-soat\|kiem-soat-va-xu-ly\|xu-ly\|ben-thu-ba`, `--phat-hien "dd/mm/yyyy hh:mm"`, `--loai-du-lieu vi-tri,sinh-trac,tai-chinh`, `--hanh-vi`, `--du-lieu`, `--hau-qua`, `--bien-phap`, `--khai-bao` |
| `scan <đường-dẫn…>` | `--ignore PD04,0900000000` (CCCD, số điện thoại, token lọt vào mã / log; giá trị luôn bị che) |
| `law [mã]` | `--tim "<từ khóa>"` |

Mọi lệnh có `--format json` khi cần xử lý tiếp. Mã thoát 1 để dùng trong CI: `diff` khi có thay đổi đạt mức `--fail-on`, `check-doc` khi hồ sơ thiếu mục hoặc lệch mã nguồn, `scan` khi có lỗi.

## Chặn ở pull request

**Azure Pipelines:** mẫu có sẵn ở [`templates/azure-pipelines-vi-pdpl.yml`](templates/azure-pipelines-vi-pdpl.yml).

**GitHub Actions:**

```yaml
- uses: actions/setup-node@v4
  with: { node-version: 20 }
- run: npx --yes github:phongptn93/vi-pdpl diff . --giao-dien web --noi-bo congty.vn --fail-on can-cap-nhat
```

Mức `can-cap-nhat` gồm: bên xử lý / bên thứ ba mới ở nước ngoài hoặc tùy vùng, loại dữ liệu nhạy cảm mới. Trường hợp phải cập nhật trong 10 ngày (NĐ 356 Điều 20 khoản 2) là thay đổi về tổ chức, ngành nghề; mã nguồn không thấy được nên công cụ không báo.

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

`src/law/*.json` là nguồn duy nhất cho mọi trích dẫn. Test chặn mục thiếu nguyên văn, nguồn hoặc ngày đối chiếu, và chặn mọi trích dẫn tới mục không có trong kho. Kho quá 90 ngày chưa đối chiếu thì CLI cảnh báo.

| Văn bản | Mục | Nguồn | Cách lấy |
|---|---|---|---|
| Luật 91/2025/QH15 | 64 | Công báo số 971–972 | Trích máy từ PDF có lớp chữ, so từng chữ với bản thứ hai |
| Nghị định 356/2025/NĐ-CP | 18 + 9 mẫu | Công báo số 18 ngày 18/01/2026 | Trích máy. Mẫu 01a, 01b, 02a, 02b, 03a, 03b, 08, 09, 10 dựng thành cấu trúc ở `src/law/mau/`, nhãn kiểm hai chiều với văn bản gốc |
| Nghị định 330/2026/NĐ-CP | 12 | Bản PDF scan có chữ ký trên xaydungchinhsach.chinhphu.vn | Chép từ ảnh trang. 9 điều đã soát lần hai độc lập; Điều 53, 54, 70 mới tự soát (trường `kiemTra`) |

Lỗi in của bản gốc được giữ nguyên: "Webstie" ở Mẫu 09 / 10, hai ô lặp ở mục 3.2 Mẫu 10 (công cụ không đếm trùng).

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
- **Không biết dữ liệu lúc chạy.** `goi-ai` khoanh vùng mã cần đọc; người dùng gõ gì vào chat, tải ảnh gì lên thì chỉ log thật mới cho biết.
- **Mọi phân loại là gợi ý theo tên.** Cột `CustomerName` của doanh nghiệp không phải họ tên cá nhân; người phụ trách xác nhận từng dòng.
- **Nơi xử lý của nhà cung cấp** lấy theo công bố chung; dịch vụ "tùy vùng" (Azure, GCP, AWS) phải ghi vùng thực tế.
- Kho luật dừng ở ngày đối chiếu ghi trong từng mục. Văn bản sửa đổi sau đó chưa có.

## Miễn trừ trách nhiệm

vi-pdpl là công cụ hỗ trợ rà soát kỹ thuật, **không phải tư vấn pháp lý** và không thay thế ý kiến của luật sư hoặc cơ quan có thẩm quyền. Bản nháp hồ sơ phải được người có trách nhiệm kiểm tra trước khi nộp. Tác giả không chịu trách nhiệm về quyết định đưa ra dựa trên kết quả của công cụ.

## Phát triển

```bash
npm test          # 51 test, node:test, không phụ thuộc
```

| Thư mục | Nội dung |
|---|---|
| `src/law/` | Kho điều khoản và biểu mẫu (JSON), `index.js` nạp và tra cứu |
| `src/inventory.js`, `src/orm.js` | Bộ phân loại cột (nguồn duy nhất) và các bộ đọc mô hình dữ liệu |
| `src/providers.js` | Danh mục nhà cung cấp dịch vụ bên ngoài |
| `src/mau.js`, `src/forms.js` | In Mẫu 09 / 10 và các mẫu dạng phẳng |
| `skills/vi-pdpl/SKILL.md` | Hướng dẫn cho agent |
| `docs/PHAN-TICH.md` | Phân tích, quyết định thiết kế, lộ trình |

Thêm nhà cung cấp hoặc quy tắc phân loại: sửa đúng tệp nguồn duy nhất, thêm test cho cả ca đúng lẫn ca dễ báo nhầm. Thêm điều khoản: chép nguyên văn từ Công báo, điền `nguon`, `doiChieu`, `kiemTra`; không điền số điều theo trí nhớ. Quy ước cho agent ở [AGENTS.md](AGENTS.md).

## Giấy phép

Mã nguồn: [MIT](LICENSE) © 2026 Phong Pham.

Nguyên văn văn bản quy phạm pháp luật và biểu mẫu trong `src/law/` được trích từ Công báo nước Cộng hòa xã hội chủ nghĩa Việt Nam; văn bản quy phạm pháp luật không thuộc đối tượng bảo hộ quyền tác giả. Xem ghi chú trong [LICENSE](LICENSE).
