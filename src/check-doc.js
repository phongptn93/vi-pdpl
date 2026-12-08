// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Kiểm một hồ sơ đánh giá tác động có sẵn: đủ nội dung theo NĐ 356 Điều 18 / 19 khoản 3 chưa,
// có khớp với mã nguồn không (bên nhận ở nước ngoài, loại dữ liệu nhạy cảm), có lỗi thời không.
import { lawPoints } from './ho-so.js';
import { loadMau } from './mau.js';

const fold = (s) => s.normalize('NFC').toLowerCase().replace(/hoá/g, 'hóa').replace(/huỷ/g, 'hủy').replace(/xoá/g, 'xóa').replace(/\s+/g, ' ');

/**
 * Dấu hiệu nội dung cho từng điểm. Mỗi phần tử của mảng là một nhóm "một trong các từ"; điểm đạt khi MỌI nhóm có mặt.
 * Chỉ là dấu hiệu có mặt, không đánh giá chất lượng nội dung.
 */
const SIGNALS = {
  'xu-ly': {
    a: [['bên kiểm soát', 'bên xử lý', 'bên nộp hồ sơ', 'thông tin cơ bản'], ['địa chỉ', 'điện thoại', 'email']],
    b: [['bảo vệ dữ liệu cá nhân'], ['bộ phận', 'nhân sự', 'người phụ trách']],
    c: [['mục đích'], ['loại dữ liệu', 'dữ liệu cá nhân cơ bản'], ['sơ đồ', 'luồng']],
    d: [['đồng ý'], ['lưu trữ', 'xóa', 'hủy', 'thời hạn']],
    đ: [['biện pháp', 'an toàn', 'bảo mật'], ['mã hóa', 'phân quyền', 'kiểm soát truy cập', 'sao lưu', 'tiêu chuẩn']],
    e: [['tuân thủ', 'tự đánh giá']],
    g: [['rủi ro', 'mức độ ảnh hưởng', 'nguy cơ'], ['giảm thiểu', 'biện pháp', 'loại bỏ']],
  },
  'xuyen-bien-gioi': {
    a: [['bên chuyển', 'bên nộp hồ sơ'], ['bên nhận']],
    b: [['bảo vệ dữ liệu cá nhân'], ['bộ phận', 'nhân sự', 'người phụ trách']],
    c: [['mục đích'], ['loại dữ liệu'], ['sơ đồ', 'luồng']],
    d: [['đồng ý'], ['lưu trữ', 'xóa', 'hủy', 'thời hạn']],
    đ: [['biện pháp', 'an toàn', 'bảo mật'], ['sau khi chuyển', 'bên nhận', 'mã hóa', 'tiêu chuẩn']],
    e: [['sơ đồ hệ thống', 'hệ thống lưu trữ', 'tính năng'], ['bên nhận', 'tiếp nhận']],
    g: [['bên thứ ba'], ['chuyển giao', 'cung cấp', 'chuyển tiếp']],
    h: [['tự đánh giá', 'tuân thủ']],
    i: [['mức độ bảo vệ', 'rủi ro'], ['giảm thiểu', 'biện pháp', 'loại bỏ']],
  },
};

const KEYS = { 'xu-ly': 'ND356.dgtd-xu-ly.noi-dung-bao-cao', 'xuyen-bien-gioi': 'ND356.xuyen-bien-gioi.noi-dung-bao-cao' };

/** Tên dễ nhận ra của nhà cung cấp trong văn bản (người viết hồ sơ ít khi ghi tên miền). */
const PROVIDER_WORDS = {
  anthropic: ['anthropic', 'claude'], openai: ['openai', 'chatgpt', 'gpt'], 'azure-openai': ['azure openai'], gemini: ['gemini'],
  vertex: ['vertex'], meta: ['whatsapp', 'meta', 'facebook', 'messenger'], telegram: ['telegram'], onesignal: ['onesignal'],
  'github-copilot': ['github', 'copilot'], atlassian: ['atlassian', 'jira', 'confluence'], notion: ['notion'], deepseek: ['deepseek'],
  mistral: ['mistral'], openrouter: ['openrouter'], fcm: ['firebase'], sendgrid: ['sendgrid'], slack: ['slack'], sentry: ['sentry'],
};

const SENSITIVE_WORDS = {
  a: ['dân tộc', 'chủng tộc'], b: ['tôn giáo', 'chính trị', 'tín ngưỡng'], c: ['đời sống riêng tư'], d: ['sức khỏe'],
  đ: ['sinh trắc', 'vân tay', 'khuôn mặt', 'di truyền'], e: ['tình dục'], g: ['tội phạm', 'vi phạm pháp luật'],
  h: ['vị trí', 'định vị', 'gps'], i: ['căn cước', 'mật khẩu'], k: ['ngân hàng', 'tài chính', 'tài khoản'],
  l: ['theo dõi hành vi', 'hoạt động sử dụng', 'nhật ký'], m: [],
};

/** Ngày muộn nhất ghi trong văn bản (dd/mm/yyyy hoặc "ngày d tháng m năm yyyy"). */
export function latestDate(text) {
  const dates = [];
  for (const m of text.matchAll(/(?<!\d)(\d{1,2})\/(\d{1,2})\/(20\d{2})(?!\d)/g)) dates.push(new Date(+m[3], +m[2] - 1, +m[1]));
  for (const m of text.matchAll(/ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(20\d{2})/gi)) dates.push(new Date(+m[3], +m[2] - 1, +m[1]));
  const valid = dates.filter((d) => !Number.isNaN(d.getTime()));
  return valid.length ? new Date(Math.max(...valid)) : null;
}

export function detectLoai(text) {
  return /xuyên biên giới/i.test(text.slice(0, 2000)) ? 'xuyen-bien-gioi' : 'xu-ly';
}

/**
 * @param {string} text  chữ của hồ sơ
 * @param {{loai?:string, snap?:object, today?:Date}} opts
 */
/**
 * Bỏ phần không phải nội dung người viết trước khi chấm: tiêu đề chép nguyên văn luật (tự chứa mọi từ khoá)
 * và dòng gợi ý [CẦN BỔ SUNG] (cũng chứa từ khoá). Không bỏ thì một bản nháp rỗng vẫn "đủ mục".
 */
export function authoredText(text, points) {
  let t = fold(text.split('\n')
    .filter((l) => !(/^\s*>/.test(l) && /CẦN BỔ SUNG/i.test(l)))
    .filter((l) => !/^\s*-?\s*☐/.test(l)) // ô chưa tích chỉ là chữ của mẫu
    .map((l) => l.replace(/\*{0,2}\[CẦN BỔ SUNG\][^|\n]*/gi, ''))
    .join('\n'));
  for (const s of [...points.map((p) => p.noiDung.replace(/[;.]$/, '')), ...formStrings()]) t = t.split(fold(s)).join(' ');
  return t;
}

let FORM_STRINGS = null;
/** Mọi chữ in sẵn của Mẫu 03a/03b/09/10 (nhãn, hướng dẫn, lựa chọn, cột) — dài trước để bỏ trọn cụm. */
function formStrings() {
  if (FORM_STRINGS) return FORM_STRINGS;
  const out = new Set();
  const take = (o) => {
    // Chỉ cụm dài: nhãn ngắn ("Điện thoại", "Email") trùng với chữ người viết, bỏ đi sẽ xoá cả nội dung thật.
    if (typeof o === 'string') { if (o.trim().length >= 20) out.add(o.trim().replace(/[:;.]$/, '')); return; }
    if (Array.isArray(o)) { o.forEach(take); return; }
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!['nguon', 'doiChieu', 'kieu', 'so', 'ghiChuTrich'].includes(k)) take(v);
  };
  for (const so of ['03a', '03b', '09', '10']) { try { take(loadMau(so)); } catch { /* thiếu tệp mẫu thì bỏ */ } }
  FORM_STRINGS = [...out].sort((a, b) => b.length - a.length);
  return FORM_STRINGS;
}

export function checkDoc(text, { loai, snap, today = new Date() } = {}) {
  const kind = loai ?? detectLoai(text);
  const points = lawPoints(KEYS[kind], '3.');
  let t = authoredText(text, points);
  // Ô đã tích (☑ ☒ ✓ √) ở mục loại dữ liệu của mẫu = đã khai loại dữ liệu.
  if (/^\s*-?\s*[☑☒✓✔√]/m.test(text)) t += ' loại dữ liệu';
  // Đối chiếu với mã nguồn dùng chữ gốc (giữ nhãn ô ĐÃ tích), chỉ bỏ ô chưa tích.
  const declared = fold(text.split('\n').filter((l) => !/^\s*-?\s*☐/.test(l)).join('\n'));
  const sections = points.map((p) => {
    const groups = SIGNALS[kind][p.diem] ?? [];
    const missing = groups.filter((g) => !g.some((w) => t.includes(fold(w))));
    return { diem: p.diem, noiDung: p.noiDung, dat: missing.length === 0, thieu: missing.map((g) => g.join(' / ')) };
  });

  const issues = [];
  if (/(nghị định|nđ)\s*(số\s*)?13\/2023/i.test(text)) issues.push({ muc: 'loi', noiDung: 'Còn dẫn Nghị định 13/2023/NĐ-CP — đã hết hiệu lực từ 01/01/2026, thay bằng Luật 91/2025/QH15 và Nghị định 356/2025/NĐ-CP.', canCu: ['L91.chuyen-tiep.ho-so-nd13', 'ND356.hieu-luc'] });
  const todo = (text.match(/\[CẦN BỔ SUNG\]|\[cần bổ sung/gi) ?? []).length;
  if (todo) issues.push({ muc: 'loi', noiDung: `Còn ${todo} chỗ [CẦN BỔ SUNG] chưa điền.`, canCu: [] });
  const last = latestDate(t); // chỉ ngày người viết ghi, không lấy ngày trong lời dẫn của mẫu / luật
  if (last) {
    const days = Math.floor((today - last) / 86_400_000);
    if (days > 183) issues.push({ muc: 'canh-bao', noiDung: `Ngày muộn nhất trong hồ sơ là ${last.toLocaleDateString('vi-VN')} (${days} ngày trước) — quá chu kỳ cập nhật 06 tháng nếu đã có thay đổi.`, canCu: ['ND356.dgtd.cap-nhat', 'ND330.dgtd-xu-ly.vi-pham'] });
  }

  if (snap) {
    for (const p of snap.providers.filter((x) => x.xuyenBienGioi === 'co')) {
      const words = PROVIDER_WORDS[p.id] ?? [p.ten.split(/[ (]/)[0].toLowerCase()];
      if (!words.some((w) => new RegExp(`(?<![\\p{L}])${w}(?![\\p{L}])`, 'iu').test(declared))) {
        issues.push({ muc: 'loi', noiDung: `Mã nguồn gửi dữ liệu tới ${p.ten} (${p.quocGia}, dùng ở ${p.modules.join(', ')}) nhưng hồ sơ không nhắc tới.`, canCu: ['L91.xuyen-bien-gioi.cac-truong-hop', 'ND356.dgtd.cap-nhat'] });
      }
    }
    const diems = [...new Set(snap.inventory.filter((r) => r.muc === 'nhay-cam').map((r) => r.diem))];
    for (const d of diems) {
      const words = SENSITIVE_WORDS[d] ?? [];
      if (words.length && !words.some((w) => declared.includes(fold(w)))) {
        const ex = snap.inventory.find((r) => r.diem === d);
        issues.push({ muc: 'canh-bao', noiDung: `Mã nguồn có dữ liệu nhạy cảm điểm ${d} (${ex.loai}, vd ${ex.table}.${ex.column}) nhưng hồ sơ không nhắc tới.`, canCu: ['ND356.nhay-cam.danh-muc'] });
      }
    }
  }
  return { loai: kind, sections, issues };
}
