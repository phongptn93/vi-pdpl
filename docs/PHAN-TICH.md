# Thiết kế vi-pdpl

Tài liệu này ghi lại vì sao vi-pdpl được làm theo hướng hiện tại: làm cho ai, máy làm phần nào, người làm phần nào, và các rủi ro đã chặn ra sao.

## 1. Khung pháp lý

Nghị định 13/2023/NĐ-CP **hết hiệu lực từ 01/01/2026**. Công cụ bám bộ văn bản mới:

| Văn bản | Nội dung chính | Hiệu lực |
|---|---|---|
| Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 | Luật gốc; phạt tối đa 5% doanh thu năm trước (chuyển dữ liệu xuyên biên giới), 10 lần khoản thu (mua bán dữ liệu), 03 tỷ đồng (vi phạm khác) — Điều 8 | 01/01/2026 |
| Nghị định 356/2025/NĐ-CP | Danh mục dữ liệu cơ bản (Điều 3), nhạy cảm (Điều 4); hồ sơ đánh giá tác động (Điều 18, 19, 20); thông báo vi phạm (Điều 28, 29); 13 mẫu biểu | 01/01/2026 |
| Nghị định 330/2026/NĐ-CP | Xử phạt vi phạm hành chính về an ninh mạng và bảo vệ dữ liệu cá nhân | 19/08/2026 |
| Nghị định 392/2026/NĐ-CP | Sửa NĐ 356 Điều 17, 18, 19, 20, 25, 26: nộp hồ sơ qua Bộ Công an / Cổng DVC, thẩm định 11 ngày làm việc, Công an tỉnh cùng thẩm định; hồ sơ nộp trước vẫn theo NĐ 356 | 15/11/2026 |

Khung pháp lý đổi bốn lần trong 11 tháng. Vì vậy mỗi mục trong kho có ngày đối chiếu, văn bản sửa đổi được ghi thành bảng ánh xạ (`src/law/sua-doi.json`) để trích dẫn tự dùng bản đang hiệu lực, và `law --status` cho thấy kho đang có những gì. Bài học: lần tìm hiểu đầu tiên đã bỏ sót NĐ 392 — công cụ không tự biết văn bản mới, phải tra định kỳ.

## 2. Bài toán

Một bản quét tìm số CCCD hay số điện thoại trong mã nguồn chạy được, nhưng ít khi tìm ra lỗi thật và không giải quyết nghĩa vụ nặng nhất. Nghĩa vụ nặng nhất với đơn vị làm phần mềm nằm ở hồ sơ:

- Hồ sơ đánh giá tác động phải mô tả **loại dữ liệu** và **sơ đồ luồng dữ liệu** (NĐ 356 Điều 19 khoản 3 điểm c). Câu trả lời nằm trong mã nguồn.
- Gọi API AI, dịch vụ nhắn tin, lưu trữ đám mây ở nước ngoài là chuyển dữ liệu xuyên biên giới (Luật 91 Điều 20 khoản 1 điểm c), mức phạt cao nhất.
- Hồ sơ phải cập nhật khi phát sinh bên xử lý, bên thứ ba mới (NĐ 356 Điều 20). Bên xử lý mới thường đến từ một pull request, và người viết hồ sơ không đọc pull request.

Hướng đã chọn: **giữ hồ sơ khớp với mã nguồn**. Máy lập danh mục, tìm luồng ra ngoài, chặn ở pull request khi danh mục thay đổi, và soạn bản nháp theo đúng biểu mẫu. Người khai phần mã nguồn không biết và chịu trách nhiệm kết luận.

## 3. Ai dùng

| Người dùng | Việc |
|---|---|
| Lập trình viên, kiến trúc sư | Biết hệ thống lưu dữ liệu cá nhân gì, gửi đi đâu; không để PR thay đổi luồng dữ liệu mà hồ sơ không biết |
| Người phụ trách bảo vệ dữ liệu, pháp chế | Có bản nháp hồ sơ theo đúng mẫu, điền sẵn phần kỹ thuật; rà hồ sơ có sẵn so với mã nguồn |
| Đơn vị cung cấp SaaS | Trả lời khách hàng "dữ liệu của chúng tôi đi đâu"; biết nghĩa vụ của mình khi là **bên xử lý** lúc có sự cố |

Các công cụ quét dữ liệu cá nhân phổ biến (Presidio, gitleaks, trufflehog) không nhận ra định dạng Việt Nam và không gắn phát hiện với điều khoản Việt Nam.

## 4. Máy làm gì, người làm gì

| Việc | Ai | Ghi chú |
|---|---|---|
| Lập danh mục bảng / cột dữ liệu cá nhân, xếp mức cơ bản / nhạy cảm | Máy, người xác nhận | Theo tên cột, mô tả; độ tin cậy từng dòng |
| Tìm điểm thu thập trên giao diện, dịch vụ bên ngoài, điểm gọi AI | Máy | Tất định, test được |
| Biết chính xác dữ liệu nào đi vào lệnh gọi AI | Người đọc mã, máy khoanh vùng | Cần lần dòng dữ liệu và cả dữ liệu lúc chạy; máy chỉ chỉ ra tệp cần đọc |
| Mục đích xử lý, cơ sở pháp lý, thời hạn lưu, người phụ trách | Người | Khai ở `.vi-pdpl/khai-bao.json` |
| Vi phạm có "có thể gây tổn hại…" không | Người | Điều kiện của Luật 91 Điều 23 khoản 1 |
| Kết luận "đã tuân thủ" | **Không ai trong công cụ** | Chỉ báo "chưa thấy", "cần xác nhận" |

## 5. Rủi ro và cách chặn

| Rủi ro | Cách chặn |
|---|---|
| Trích sai điều, trích văn bản hết hiệu lực | Kho điều khoản là nguồn duy nhất, nguyên văn từ Công báo, mỗi mục có nguồn, ngày đối chiếu, cách kiểm (`kiemTra`). Test chặn trích dẫn tới mục không có trong kho |
| Mô hình bịa số điều | Skill chỉ trích qua `vi-pdpl law`; không có trong kho thì nói "chưa có trong kho" |
| Báo nhầm nhiều, người dùng bỏ công cụ | Tên chung (Name, Phone, Fingerprint) chỉ tính ở lớp đối tượng con người; mỗi báo nhầm gặp trên mã thật thành một test |
| Bản nháp chưa điền được chấm là "đủ mục" | `check-doc` bỏ chữ in sẵn của luật / mẫu và dòng `[CẦN BỔ SUNG]` trước khi chấm |
| Hàm tên "Scrub / Mask" bị coi là che dữ liệu cá nhân | `goi-ai` chỉ tính khi thân hàm có bằng chứng xử lý điện thoại, email, CCCD… |
| Công cụ tự làm rò dữ liệu | Giá trị tìm được luôn bị che; không gửi gì ra mạng; baseline chỉ chứa tên bảng / cột |
| Bị hiểu là tư vấn pháp lý | Câu miễn trừ trong mọi đầu ra |

## 6. Kiến trúc

```
vi-pdpl/
├── .claude-plugin/        plugin.json, marketplace.json
├── skills/vi-pdpl/        SKILL.md — hướng dẫn agent chọn lệnh, đọc kết quả, giới hạn
├── bin/vi-pdpl.js         CLI, Node ≥ 18, không phụ thuộc
├── src/
│   ├── law/               kho điều khoản (JSON) + mau/ (Mẫu 01a … 10 có cấu trúc)
│   ├── inventory.js       bộ phân loại cột — NGUỒN DUY NHẤT; đọc C# EF Core, SQL
│   ├── orm.js             Prisma, TypeORM, JPA, Django, SQLAlchemy
│   ├── thu-thap.js        điểm thu thập trên giao diện
│   ├── providers.js       danh mục nhà cung cấp — NGUỒN DUY NHẤT
│   ├── flows.js           dịch vụ bên ngoài trong mã + cấu hình
│   ├── goi-ai.js          khoanh vùng dữ liệu vào lệnh gọi AI
│   ├── snapshot.js        baseline + so sánh (nhận bảng đổi tên)
│   ├── khai-bao.js        phần người khai
│   ├── mau.js, forms.js   in Mẫu 09 / 10 và mẫu dạng phẳng
│   ├── ho-so.js           bản nháp theo điểm luật
│   ├── check-doc.js, docx.js   kiểm hồ sơ có sẵn (.docx không cần thư viện)
│   ├── su-co.js           nghĩa vụ khi có sự cố theo vai trò
│   └── scan.js, detectors.js   tìm giá trị dữ liệu cá nhân lọt vào mã / log
├── templates/             mẫu Azure Pipelines
├── examples/              dự án mẫu cho README
└── test/                  node:test
```

## 7. Còn có thể làm

- Bộ đọc cho thêm ngôn ngữ / ORM (Go GORM, Ruby on Rails, .NET Dapper).
- Danh mục nhà cung cấp theo vùng triển khai thực tế (đọc cấu hình Terraform / Bicep để biết vùng Azure, GCP, AWS).
- Ghi nhận dữ liệu thật đi vào lệnh gọi AI trong môi trường thử (log mẫu, đã che) để thay cho phần khoanh vùng tĩnh.
- Người có chuyên môn pháp lý soát kho điều khoản; ghi kết quả vào trường `kiemTra`.

## Nguồn

Văn bản gốc: Công báo nước Cộng hòa xã hội chủ nghĩa Việt Nam — đường dẫn từng mục ở trường `nguon` trong `src/law/`.

Tóm tắt báo chí dùng ở bước tìm hiểu ban đầu:

- [LuatVietnam — Luật Bảo vệ dữ liệu cá nhân và văn bản hướng dẫn](https://luatvietnam.vn/linh-vuc-khac/luat-bao-ve-du-lieu-ca-nhan-moi-nhat-va-van-ban-huong-dan-883-106497-article.html)
- [Xây dựng chính sách — Nghị định 330/2026/NĐ-CP](https://xaydungchinhsach.chinhphu.vn/nghi-dinh-330-2026-nd-cp-ve-xu-phat-vi-pham-hanh-chinh-trong-linh-vuc-an-ninh-mang-119260824172446407.htm)
- [Báo Chính phủ — mức xử phạt](https://baochinhphu.vn/muc-xu-phat-vi-pham-hanh-chinh-doi-voi-hanh-vi-vi-pham-ve-bao-ve-du-lieu-ca-nhan-102260822154959691.htm)
