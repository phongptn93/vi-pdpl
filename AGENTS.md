# Hướng dẫn cho agent

- Mẫu phát hiện chỉ sửa ở `src/detectors.js`; trích dẫn pháp lý chỉ sửa ở `src/law/`. Không điền số điều, nguyên văn theo trí nhớ: phải có `nguon` (URL văn bản chính thức) và `doiChieu` (ngày).
- Mọi giá trị dữ liệu cá nhân tìm được phải qua `mask()` trước khi in. Test chặn việc in nguyên giá trị.
- Trước khi kết thúc thay đổi: `npm run check`. Văn bản tiếng Việt trong repo phải qua `vi-humanizer scan` mức "ít dấu hiệu".
- Tên lệnh / cờ / giá trị: chuẩn tiếng Anh, bí danh tiếng Việt không dấu — khai ở `src/cli-names.js`, không khai ở chỗ khác. Chữ in ra giữ tiếng Việt. Ký hiệu trên terminal chỉ dùng ký tự có trong phông đơn cách (`src/term.js` SYM), không emoji.
- Đổi kiểu in terminal ⇒ `npm run demo` để dựng lại `docs/demo.svg`.
- Đổi `src/docx-write.js` ⇒ mở tệp sinh ra bằng Word (hoặc LibreOffice) và xem ảnh trang; test chỉ kiểm cấu trúc, không kiểm được bố cục. Không tự thêm chữ ngoài mẫu gốc (vd khối ký cho Mẫu 09 / 10).
- Văn bản pháp luật mới (sửa đổi / hướng dẫn / xử phạt): chép nguyên văn từ Công báo vào `src/law/<văn-bản>.json`; khoản sửa đổi ghi vào `src/law/sua-doi.json` (cũ → mới, ngày hiệu lực, căn cứ) thay vì sửa mục cũ; thêm văn bản vào danh mục `src/law/van-ban.json`. Mỗi lần tra văn bản mới — kể cả khi không thấy gì — ghi `traVanBanMoi.ngay`, truy vấn đã dùng và kết quả. Workflow `law-freshness` mở issue nhắc khi quá `hanTraLai` ngày.
