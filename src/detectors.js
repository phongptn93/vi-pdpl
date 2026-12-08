// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Mẫu phát hiện dữ liệu cá nhân Việt Nam — NGUỒN DUY NHẤT cho CLI và tài liệu.
//
// Quy ước:
//  - `re` viết như chuỗi, dịch với cờ `giu`. Ranh giới số dùng (?<!\d) / (?!\d).
//  - `validate(match)`: kiểm thêm sau regex (cấu trúc CCCD…) để giảm báo nhầm.
//  - `canCu`: mã mục trong kho điều khoản (src/law). Kho chưa đối chiếu thì CLI ghi rõ.
//  - Giá trị tìm được LUÔN được che khi in (xem mask.js).

// Mã tỉnh/thành trên CCCD 12 số (3 chữ số đầu), theo danh sách mã nơi đăng ký khai sinh.
// CẦN ĐỐI CHIẾU với văn bản hiện hành của Bộ Công an trước khi phát hành.
const CCCD_PROVINCES = new Set(
  ('001 002 004 006 008 010 011 012 014 015 017 019 020 022 024 025 026 027 030 031 033 034 035 036 037 038 ' +
    '040 042 044 045 046 048 049 051 052 054 056 058 060 062 064 066 067 068 070 072 074 075 077 079 080 082 ' +
    '083 084 086 087 089 091 092 093 094 095 096').split(' '),
);

/** CCCD: mã tỉnh hợp lệ + chữ số thứ 4 (thế kỷ + giới tính) 0–9; loại dãy toàn một chữ số. */
function isPlausibleCccd(digits) {
  if (!CCCD_PROVINCES.has(digits.slice(0, 3))) return false;
  if (/^(\d)\1+$/.test(digits)) return false;
  return true;
}

const ID_CTX = '(cmnd|cccd|căn cước|can_?cuoc|chứng minh|identity|id_?card|national_?id|so_?giay_?to|personal_?id)';
const BANK_CTX = '(stk|số tài khoản|so_?tai_?khoan|bank_?account|account_?(no|number)|iban)';
const TAX_CTX = '(mst|mã số thuế|ma_?so_?thue|tax_?(code|id|no))';
const SEP = '[\\s"\'`:=]{1,6}';

/** @type {Array<{id:string,group:string,label:string,level:'error'|'warning'|'info',re:string,validate?:(m:string)=>boolean,valueGroup?:number,fix:string,canCu:string[]}>} */
export const DETECTORS = [
  // ─── Định danh ────────────────────────────────────────────────────────────────
  {
    id: 'PD01', group: 'dinh-danh', label: 'Số CCCD 12 số', level: 'error',
    re: '(?<![\\d.,])(\\d{12})(?![\\d.,])', valueGroup: 1,
    validate: isPlausibleCccd,
    fix: 'Không để CCCD thật trong mã, dữ liệu mẫu, log. Dùng dữ liệu giả hoặc che (vd 001••••••789).',
    canCu: ['L91.dinh-nghia.dlcn-co-ban'],
  },
  {
    id: 'PD02', group: 'dinh-danh', label: 'Số CMND 9 số (có nhãn đi kèm)', level: 'error',
    re: `${ID_CTX}${SEP}(\\d{9})(?!\\d)`, valueGroup: 2,
    fix: 'Như CCCD: dùng dữ liệu giả hoặc che.',
    canCu: ['L91.dinh-nghia.dlcn-co-ban'],
  },
  {
    id: 'PD03', group: 'lien-lac', label: 'Số điện thoại di động Việt Nam', level: 'warning',
    re: '(?<![\\d+])((?:\\+84|84|0)[35789]\\d(?:[ .-]?\\d){7})(?!\\d)', valueGroup: 1,
    fix: 'Thay bằng số giả (vd 0900000000) trong mã và dữ liệu mẫu; che khi ghi log.',
    canCu: ['L91.dinh-nghia.dlcn-co-ban'],
  },
  {
    id: 'PD04', group: 'lien-lac', label: 'Địa chỉ email', level: 'info',
    re: '([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,})', valueGroup: 1,
    validate: (m) => !/@(example|test|localhost|domain)\./i.test(m) && !/\.(png|jpg|svg|webp)$/i.test(m),
    fix: 'Email người thật trong mã / dữ liệu mẫu ⇒ thay bằng @example.com.',
    canCu: ['L91.dinh-nghia.dlcn-co-ban'],
  },
  // ─── Tài chính (nhạy cảm) ─────────────────────────────────────────────────────
  {
    id: 'PD05', group: 'tai-chinh', label: 'Số tài khoản ngân hàng (có nhãn đi kèm)', level: 'error',
    re: `${BANK_CTX}${SEP}(\\d{8,19})(?!\\d)`, valueGroup: 3,
    fix: 'Thông tin tài khoản là dữ liệu nhạy cảm: không để trong mã; mã hoá khi lưu.',
    canCu: ['ND356.nhay-cam.danh-muc'],
  },
  {
    id: 'PD06', group: 'dinh-danh', label: 'Mã số thuế (có nhãn đi kèm)', level: 'warning',
    re: `${TAX_CTX}${SEP}(\\d{10}(?:-\\d{3})?)(?![\\d-])`, valueGroup: 3,
    fix: 'MST cá nhân là dữ liệu cá nhân; MST doanh nghiệp thì bỏ qua (thêm vào danh sách bỏ qua).',
    canCu: ['L91.dinh-nghia.dlcn-co-ban'],
  },
  // ─── Ghi log / rò rỉ ──────────────────────────────────────────────────────────
  {
    id: 'PD10', group: 'ro-ri', label: 'Ghi log trường dữ liệu cá nhân hoặc bí mật', level: 'error',
    re: '((?:console\\.(?:log|info|warn|error|debug)|_?logger\\.\\w+|Log\\.\\w+|_log\\.\\w+)\\s*\\([^\\n)]*?(?<![A-Za-z])(password|passwd|matKhau|cccd|cmnd|identityNumber|idCard|phoneNumber|soDienThoai|accessToken|refreshToken|bankAccount)\\b)',
    valueGroup: 2,
    fix: 'Không ghi trường này ra log; nếu cần truy vết thì ghi id nội bộ hoặc giá trị đã che.',
    canCu: ['L91.nguyen-tac.bien-phap'],
  },
  {
    id: 'PD11', group: 'ro-ri', label: 'Token truy cập trong URL (access_token=)', level: 'warning',
    re: '([?&]access_token=)',
    valueGroup: 1,
    fix: 'Token trong URL dễ lọt vào log proxy / trình duyệt. Nếu bắt buộc (WebSocket/SignalR) thì hạ mức log để không in URL.',
    canCu: ['L91.nguyen-tac.bien-phap'],
  },
  // ─── Trường dữ liệu nhạy cảm trong entity / schema ────────────────────────────
  {
    id: 'PD20', group: 'nhay-cam', label: 'Trường dữ liệu nhạy cảm (sức khoẻ, sinh trắc, vị trí, tôn giáo…)', level: 'info',
    re: '(?<![A-Za-z])((?:health|medical|suc_?khoe|benh_?an|blood_?type|nhom_?mau|fingerprint|van_?tay|face_?(?:id|template|embedding)|biometric|sinh_?trac|religion|ton_?giao|ethnic|dan_?toc|political|dang_?phai|criminal|tien_?an|sexual|gioi_?tinh_?thuc|latitude|longitude|gps_?location|vi_?tri_?hien_?tai)[A-Za-z_]*)(?![A-Za-z])',
    valueGroup: 1,
    fix: 'Xác nhận đây có phải dữ liệu cá nhân nhạy cảm không; nếu có: ghi vào danh mục dữ liệu, mã hoá khi lưu, giới hạn quyền xem, cân nhắc đánh giá tác động.',
    canCu: ['ND356.nhay-cam.danh-muc', 'ND356.dgtd-xu-ly.ho-so'],
  },
];

export const GROUPS = {
  'dinh-danh': 'Định danh cá nhân',
  'lien-lac': 'Thông tin liên lạc',
  'tai-chinh': 'Tài chính',
  'ro-ri': 'Rò rỉ qua log / URL',
  'nhay-cam': 'Trường dữ liệu nhạy cảm',
};
