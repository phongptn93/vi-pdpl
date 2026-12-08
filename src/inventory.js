// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Danh mục dữ liệu cá nhân: đọc entity C# (EF Core) hoặc CREATE TABLE trong SQL, phân loại từng cột.
//
// Phân loại NHẠY CẢM bám đúng các điểm của Nghị định 356/2025/NĐ-CP, Điều 4, khoản 1 (src/law/ND356.json).
// Bộ này chỉ GỢI Ý theo tên cột + mô tả XML; người phụ trách phải xác nhận từng dòng.

import { sep } from 'node:path';
import { walk, readSafe } from './files.js';
import { inventoryOrm } from './orm.js';

const N = (s) => s.toLowerCase().replace(/[_\s-]/g, '');

// Lớp đối tượng là CON NGƯỜI ⇒ cột tên chung (Name, Phone, Address, Fingerprint…) mới tính.
const PERSON_ENTITY = /(user|employee|worker|staff|person|customer|contact|member|requester|nhanvien|congnhan|candidate|driver|operator|technician|assignee|visitor|patient|student|recipient|subscriber)/i;
// UserGroup.Name, UserRole.Name, CustomerType.Name… là tên nhóm / danh mục, không phải người.
const NOT_PERSON_ENTITY = /(group|role|type|setting|config|status|category|permission|template|mapping|level|policy)s?$/i;
const isPersonEntity = (e) => PERSON_ENTITY.test(e) && !NOT_PERSON_ENTITY.test(e);

/**
 * Quy tắc phân loại. `m` khớp tên cột đã chuẩn hoá (N); `d` khớp mô tả XML (tiếng Việt / Anh).
 * `person: true` ⇒ chỉ áp khi lớp là đối tượng con người.
 * muc: 'co-ban' | 'nhay-cam' | 'xac-thuc' (bí mật xác thực: không phải danh mục nhạy cảm nhưng phải bảo vệ)
 * diem: điểm của NĐ 356 Điều 4 khoản 1.
 */
const RULES = [
  // ── Nhạy cảm (NĐ 356 Điều 4 khoản 1) ─────────────────────────────────────────
  // Không dùng "race" trần: trong mã thường là race condition.
  { loai: 'Dân tộc, chủng tộc', muc: 'nhay-cam', diem: 'a', m: /^(ethnic\w*|ethnicity|dantoc|chungtoc)$/ },
  { loai: 'Quan điểm chính trị, tôn giáo', muc: 'nhay-cam', diem: 'b', m: /^(religion\w*|tongiao|political\w*|dangphai|tinnguong|belief)$/ },
  // "health" trần gặp nhiều ở thiết bị (MachineHealth, HealthCheck) ⇒ chỉ tính ở lớp con người.
  { loai: 'Sức khoẻ', muc: 'nhay-cam', diem: 'd', m: /(bloodtype|nhommau|benhan|benhly|suckhoe|medicalrecord|medicalhistory)/ },
  { loai: 'Sức khoẻ', muc: 'nhay-cam', diem: 'd', m: /(health\w*|medical\w*|disease\w*|vaccin\w*|allerg\w*)/, person: true },
  // "iris" phải đứng đầu: chuỗi con của AiRiskClass ("a-iris-kclass"). fingerprinthash bỏ: thường là băm nội dung tệp.
  { loai: 'Sinh trắc học', muc: 'nhay-cam', diem: 'đ', m: /(fingerprint(template|data|image)|vantay|face(embedding|template|vector)|^faceid$|biometric|sinhtrac|^iris(scan|template|image)?$|voiceprint)/ },
  { loai: 'Sinh trắc học', muc: 'nhay-cam', diem: 'đ', m: /^fingerprint$/, person: true },
  { loai: 'Đời sống tình dục, xu hướng tình dục', muc: 'nhay-cam', diem: 'e', m: /(sexualorientation|xuhuongtinhduc)/ },
  { loai: 'Tội phạm, vi phạm pháp luật', muc: 'nhay-cam', diem: 'g', m: /(criminal\w*|tienan|tiensu(toi|vi)pham|conviction)/ },
  { loai: 'Vị trí qua dịch vụ định vị', muc: 'nhay-cam', diem: 'h', m: /^(latitude|longitude|lat|lng|lon|gps\w*|geolocation|currentlocation|vitrihientai|toado\w*)$/ },
  { loai: 'Hình ảnh thẻ căn cước / CCCD / CMND', muc: 'nhay-cam', diem: 'i', m: /((idcard|cccd|cmnd|identitycard|nationalid|cancuoc)(front|back|image|photo|scan|url|file)|anh(cccd|cmnd|cancuoc))/ },
  { loai: 'Tài chính, ngân hàng', muc: 'nhay-cam', diem: 'k', m: /^(bankaccount\w*|sotaikhoan\w*|bankaccountnumber|cardnumber|creditcard\w*|sothe(nganhang)?|iban|salary\w*|luongcoban|mucluong|tienluong|income|thunhap)$/ }, // không dùng "luong" trần: lượng (SoLuong) hay lương đều viết "luong"
  // UserAgent riêng lẻ chưa chắc là "theo dõi hành vi"; cả bảng nhật ký hoạt động mới là — người rà quyết định.
  { loai: 'Theo dõi hành vi sử dụng dịch vụ', muc: 'nhay-cam', diem: 'l', m: /^(useragent|clickstream|browsinghistory|lastactivity\w*)$/, tinCay: 'trung-binh' },
  // ── Cơ bản (Luật 91 Điều 2 khoản 2) ──────────────────────────────────────────
  { loai: 'Số định danh (CCCD, CMND, hộ chiếu, BHXH, MST cá nhân)', muc: 'co-ban', m: /^(cccd|cmnd|identitynumber|idnumber|idcard(no|number)?|nationalid|cancuoc\w*|passport\w*|hochieu|socialinsurance\w*|sobhxh|bhxh\w*|personaltaxcode|mstcanhan)$/ },
  { loai: 'Họ tên', muc: 'co-ban', m: /^(fullname|hoten|hovaten|firstname|lastname|middlename|employeename|tennhanvien|personname|contactname|requestername|receivername|nguoinhan|sendername|authorname|fromname|speakername|assigneename|ownername|tennguoigui)$/ },
  // Khách hàng B2B thường là doanh nghiệp — vẫn liệt kê nhưng để người xác nhận.
  { loai: 'Họ tên', muc: 'co-ban', m: /^(customername|tenkhachhang|buyername)$/, tinCay: 'trung-binh' },
  { loai: 'Họ tên', muc: 'co-ban', m: /^(name|displayname|ten)$/, person: true },
  { loai: 'Liên lạc (điện thoại)', muc: 'co-ban', m: /^(phone|phonenumber|\w*phone(number)?|mobile(phone|number)?|sodienthoai\w*|sdt|tel|telephone|zalophone)$/ },
  { loai: 'Liên lạc (email)', muc: 'co-ban', m: /(^email$|emailaddress|^mail$|contactemail|useremail|personalemail)/ },
  { loai: 'Địa chỉ', muc: 'co-ban', m: /^(address\w*|diachi\w*|homeaddress|permanentaddress|thuongtru|tamtru)$/, person: true },
  { loai: 'Ngày sinh', muc: 'co-ban', m: /^(birthdate|dateofbirth|dob|ngaysinh|birthday)$/ },
  { loai: 'Giới tính', muc: 'co-ban', m: /^(gender|genderid|gioitinh|sex)$/ },
  { loai: 'Quốc tịch, tình trạng hôn nhân', muc: 'co-ban', m: /^(nationality|quoctich|maritalstatus\w*|honnhan)$/ },
  { loai: 'Ảnh chân dung', muc: 'co-ban', m: /^(avatar\w*|photo\w*|portrait|anhdaidien|anhthe)$/, person: true },
  { loai: 'Mã nhân viên, chức danh', muc: 'co-ban', m: /^(employeecode|employeeid|manhanvien|staffcode|position|chucvu|jobtitle)$/ },
  { loai: 'Tên đăng nhập', muc: 'co-ban', m: /^(username|loginname|tendangnhap|account)$/ },
  { loai: 'Định danh thiết bị, IP', muc: 'co-ban', m: /^(ipaddress|ip|clientip|deviceid|devicetoken|pushtoken|fcmtoken)$/ },
  // ── Bí mật xác thực ──────────────────────────────────────────────────────────
  { loai: 'Mật khẩu / bí mật xác thực', muc: 'xac-thuc', m: /^(password|passwordhash|passwordsalt|matkhau|secret|secrethash|secretcipher|secretencrypted|secretsealed|apikey|apisecret|clientsecret|accesstoken|refreshtoken|otp|otpcode|pin)$/ }, // không tính PasswordFormatId, SecretExpiresAt…
];

// Mô tả XML (/// <summary>) gợi ý khi tên cột không rõ.
const DESC_RULES = [
  { loai: 'Liên lạc (điện thoại)', muc: 'co-ban', d: /số điện thoại|phone number/i },
  { loai: 'Số định danh (CCCD, CMND, hộ chiếu, BHXH, MST cá nhân)', muc: 'co-ban', d: /căn cước|cccd|chứng minh nhân dân|hộ chiếu/i },
  { loai: 'Sức khoẻ', muc: 'nhay-cam', diem: 'd', d: /sức khỏe|sức khoẻ|bệnh án|khám bệnh/i },
  { loai: 'Vị trí qua dịch vụ định vị', muc: 'nhay-cam', diem: 'h', d: /vị trí gps|tọa độ|toạ độ/i },
];

const AUDIT = /^(createdby|updatedby|modifiedby|deletedby|approvedby|submittedby|confirmedby|rejectedby|cancelledby|closedby|assignedby|requestedby)$/;
const PRIMITIVE = /^(string|int|long|short|decimal|double|float|bool|DateTime|DateTimeOffset|DateOnly|TimeOnly|TimeSpan|Guid|byte\[\])\??$/;

/** Phân loại một cột. Trả về null nếu không phải dữ liệu cá nhân. */
export function classify(column, { entity = '', description = '' } = {}) {
  const n = N(column);
  if (AUDIT.test(n)) return { loai: 'Người thao tác (tên đăng nhập)', muc: 'co-ban', audit: true, tinCay: 'cao' };
  const isPerson = isPersonEntity(entity);
  for (const r of RULES) {
    if (r.person && !isPerson) continue;
    if (r.m.test(n)) return { loai: r.loai, muc: r.muc, diem: r.diem, tinCay: r.person || r.tinCay ? (r.tinCay ?? 'trung-binh') : 'cao' };
  }
  for (const r of DESC_RULES) {
    if (description && r.d.test(description)) return { loai: r.loai, muc: r.muc, diem: r.diem, tinCay: 'thap' };
  }
  return null;
}

// ─── Đọc C# ────────────────────────────────────────────────────────────────────

const CLASS_RE = /\bclass\s+(\w+)(?:<[^>]+>)?\s*(?::\s*([^{;]+?))?\s*\{/g; // "{" thường nằm dòng sau
const PROP_RE = /((?:\s*\/\/\/[^\n]*\n)*)\s*public\s+(?:virtual\s+|required\s+)*([\w.<>?,[\]]+)\s+(\w+)\s*\{\s*get;/g;
const MAP_RE = /class\s+\w+\s*:\s*\w*EntityTypeConfiguration<(\w+)>/;
const TOTABLE_RE = /ToTable\(\s*(?:nameof\((\w+)\)|"([^"]+)")/;
const IGNORE_RE = /\.Ignore\(\s*\w+\s*=>\s*\w+\.(\w+)\s*\)/g;

function summaryText(block) {
  return block.replace(/\/\/\/\s?/g, '').replace(/<\/?[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Tên module = thư mục Plugins/<x> hoặc Presentation/<x>; không có thì thư mục cha của Entities. */
export function moduleOf(file) {
  const parts = file.split(/[\\/]/);
  const i = parts.findIndex((p) => ['Plugins', 'Presentation', 'Library', 'Data', 'Shared', 'projects'].includes(p));
  if (i >= 0 && parts[i + 1]) return parts[i + 1];
  const k = parts.findIndex((p) => ['k8s', 'deploy', 'docker', 'CICD'].includes(p));
  if (k >= 0) return parts[k + 1] && !/\.\w+$/.test(parts[k + 1]) ? `${parts[k]}/${parts[k + 1]}` : parts[k];
  const e = parts.lastIndexOf('Entities');
  if (e > 0) return parts[e - 1];
  // Không có mốc quen thuộc: lấy hai cấp thư mục ("Api/Ai") — một cấp ("Ai") thường quá chung để hiểu.
  return parts.slice(-3, -1).filter(Boolean).join('/');
}

function parseMaps(files) {
  const tables = new Map();
  const ignored = new Map();
  for (const f of files) {
    if (!/Map(ping)?\.cs$/i.test(f) && !/EFMapping/i.test(f)) continue;
    const src = readSafe(f);
    if (src === null) continue;
    const m = MAP_RE.exec(src);
    if (!m) continue;
    const t = TOTABLE_RE.exec(src);
    if (t) tables.set(m[1], t[1] ?? t[2]);
    ignored.set(m[1], new Set([...src.matchAll(IGNORE_RE)].map((x) => x[1])));
  }
  return { tables, ignored };
}

function isEntityFile(file, src) {
  return /[\\/]Entities[\\/]/i.test(file) || /:\s*(BaseEntity|Entity<|AuditableEntity)/.test(src);
}

/** Đọc entity C# trong thư mục, trả về danh sách cột dữ liệu cá nhân. */
export function inventoryCSharp(root) {
  const files = [...walk(root, new Set(['.cs']))];
  const { tables, ignored } = parseMaps(files);
  const rows = [];
  for (const f of files) {
    const src = readSafe(f);
    if (src === null) continue;
    if (!isEntityFile(f, src)) continue;
    for (const c of src.matchAll(CLASS_RE)) {
      const entity = c[1];
      const body = sliceClass(src, c.index + c[0].length);
      const skip = ignored.get(entity) ?? new Set();
      for (const p of body.matchAll(PROP_RE)) {
        const [, doc, type, name] = p;
        if (!PRIMITIVE.test(type) || skip.has(name)) continue;
        const description = summaryText(doc);
        const k = classify(name, { entity, description });
        if (k) rows.push({ module: moduleOf(f), table: tables.get(entity) ?? entity, entity, column: name, type, description, file: f, ...k });
      }
    }
  }
  return rows;
}

/** Cắt thân lớp theo cặp ngoặc nhọn (đủ dùng cho entity, không xử lý ngoặc trong chuỗi). */
function sliceClass(src, start) {
  let depth = 1;
  for (let i = start; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(start, i);
  }
  return src.slice(start);
}

// ─── Đọc SQL ───────────────────────────────────────────────────────────────────

const CREATE_RE = /CREATE\s+TABLE\s+(?:\[?\w+\]?\.)?\[?(\w+)\]?\s*\(([\s\S]*?)\n\s*\)\s*(?:;|GO|\n|$)/gi;
const COL_RE = /^\s*\[?(\w+)\]?\s+\[?(\w+)\]?/;

export function inventorySql(root) {
  const rows = [];
  for (const f of walk(root, new Set(['.sql']))) {
    const src = readSafe(f);
    if (src === null) continue;
    for (const t of src.matchAll(CREATE_RE)) {
      for (const line of t[2].split('\n')) {
        const m = COL_RE.exec(line);
        if (!m || /^(constraint|primary|foreign|unique|index|check)$/i.test(m[1])) continue;
        const k = classify(m[1], { entity: t[1] });
        if (k) rows.push({ module: moduleOf(f), table: t[1], entity: t[1], column: m[1], type: m[2], description: '', file: f, ...k });
      }
    }
  }
  return rows;
}

export function inventory(root) {
  const seen = new Set();
  return [...inventoryCSharp(root), ...inventorySql(root), ...inventoryOrm(root, classify, moduleOf)].filter((r) => {
    const k = `${r.module}${sep}${r.table}.${r.column}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Tóm tắt: số bảng, số cột theo mức; nhóm nhạy cảm theo điểm. */
export function summarize(rows) {
  const real = rows.filter((r) => !r.audit);
  const tables = new Set(real.map((r) => `${r.module}.${r.table}`));
  const auditTables = new Set(rows.filter((r) => r.audit).map((r) => `${r.module}.${r.table}`));
  const byMuc = {};
  for (const r of real) byMuc[r.muc] = (byMuc[r.muc] ?? 0) + 1;
  const nhayCam = {};
  for (const r of real.filter((x) => x.muc === 'nhay-cam')) (nhayCam[`${r.diem}) ${r.loai}`] ??= []).push(`${r.module}.${r.table}.${r.column}`);
  return { tables: tables.size, columns: real.length, byMuc, nhayCam, auditTables: auditTables.size };
}
