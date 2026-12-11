// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Kiểm quyền xóa và thời hạn lưu: với mỗi bảng có dữ liệu cá nhân, mã nguồn có cách nào làm dữ liệu
// THẬT SỰ biến mất không (xóa thật, job dọn theo thời hạn), hay chỉ đánh dấu IsDeleted và giữ mãi.
//
// Chỉ đọc mã, không đọc cơ sở dữ liệu: "không thấy" nghĩa là không thấy trong mã, không phải "không có".
// Job dọn chạy bằng SQL Agent, script vận hành ngoài repo… mã không cho biết — báo cáo nói rõ điều này.
import { relative } from 'node:path';
import { walk, readSafe } from './files.js';
import { inventory, moduleOf } from './inventory.js';

const CODE_EXT = new Set(['.cs', '.ts', '.js', '.mjs', '.py', '.java', '.kt', '.sql', '.prisma']);
const CONFIG_EXT = new Set(['.json', '.yml', '.yaml', '.config', '.env', '.properties']);

/** Động từ xóa thật trong C# (repository chung của nhiều dự án .NET: DeleteAsync = Remove). */
const HARD_VERB_CS = 'DeleteAsync|Delete|Remove|RemoveRange|ExecuteDelete(?:Async)?|HardDelete\\w*';
/** Lọc nhanh dòng có thể chứa thao tác xóa thật. */
const HARD_LINE = /\.(Delete\w*|Remove\w*|ExecuteDelete\w*|HardDelete\w*|delete\w*|destroy|remove)\s*\(|\bDELETE\s|\bdelete\s+from\b|TRUNCATE\s+TABLE/;

/** Dấu hiệu tệp chạy theo lịch (job nền). */
const JOB_FILE = /RecurringJob\.AddOrUpdate|:\s*BackgroundService\b|\bIHostedService\b|\[AutomaticRetry|@Scheduled\b|@Cron\b|cron\.schedule|node-cron|schedule\.every|beat_schedule|@periodic_task|\bIJob\b/;
const JOB_NAME = /(Job|Worker|Cleanup|Purge|Retention|Housekeeping|Janitor)\.(cs|ts|js|py|java|kt)$/i;
/** Thân khối {…} đầu tiên sau vị trí `from` (cân ngoặc); null nếu không thấy trong 400 ký tự. */
function bodyOf(src, from) {
  const open = src.indexOf('{', from);
  if (open < 0 || open - from > 400) return null;
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(open, i + 1);
  }
  return src.slice(open, open + 3000);
}

/** Tên hàm / lớp cho thấy việc dọn theo thời hạn. */
const PURGE_NAME = /purge|cleanup|clean_?up|expire|retention|housekeep|prune|sweep|janitor/i;
/** Cài đặt thời hạn lưu. */
const RETENTION_SETTING = /\b(\w*(?:Retention|PurgeAfter|KeepDays|DeleteAfter|ExpireAfter|TtlDays|TimeToLive|MaxAgeDays|SoftDeleted\w*Days|AuditIp\w*Days|Purge\w*Days)\w*|expireAfterSeconds|ThoiHanLuu\w*)\b/;
/** Thao tác khử nhận dạng / ẩn danh hóa. */
const ANONYMIZE = /\b\w*(Anonymi[sz]e|Pseudonymi[sz]e|Deidentif\w*|KhuNhanDang)\w*\b/i;
/** Điểm cho chủ thể yêu cầu xóa (xóa tài khoản, quên tôi). */
const ERASURE_ENDPOINT = /\b\w*(DeleteMyAccount|DeleteAccount|DeleteMe(?=Async\b|\b)|EraseMe|ForgetMe|ForgetUser|RightToBeForgotten|DataSubjectRequest|PersonalDataErasure|XoaTaiKhoan)\w*\b/i;
/** Tên cài đặt thời hạn phải mang đơn vị thời gian — loại tên lớp / interface (IAiChannelInboundRetention). */
const RETENTION_UNIT = /(Days|Years|Months|Hours|Minutes|Seconds|Period|Duration|Ttl\w*|TimeToLive|expireAfterSeconds)$/i;

/** Đánh dấu xóa mềm ở định nghĩa entity (mọi ORM). */
const SOFT_MARK = /\bISoft\w*Delet\w*|\bIsDeleted\b|\bDeletedAt\b|\bDeletedOn\b|\bdeleted_at\b|\bis_deleted\b|@DeleteDateColumn|paranoid\s*:\s*true|@SQLDelete|@SoftDelete|SoftDeleteModel|SoftDeletes\b/;

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Cây kế thừa lớp C#: tên lớp → [lớp cha / interface]. */
function csharpHierarchy(files) {
  const bases = new Map();
  const props = new Map();
  for (const f of files) {
    const src = readSafe(f);
    if (src === null) continue;
    for (const m of src.matchAll(/\b(?:class|interface|record)\s+(\w+)(?:<[^>{]*>)?\s*:\s*([^{\n]+)/g)) {
      bases.set(m[1], m[2].split(',').map((s) => s.trim().replace(/<.*$/, '').replace(/\s*where\b.*$/, '')).filter(Boolean));
    }
    for (const m of src.matchAll(/\b(?:class|record)\s+(\w+)[^{]*\{/g)) {
      // chỉ cần biết lớp có thuộc tính IsDeleted / DeletedAt hay không: nhìn 4000 ký tự đầu thân lớp
      if (/\bbool\??\s+IsDeleted\b|\bDateTime\w*\??\s+Deleted(At|On)\b/.test(src.slice(m.index, m.index + 4000))) props.set(m[1], true);
    }
  }
  return { bases, props };
}

function isSoftCSharp(entity, h, seen = new Set()) {
  if (seen.has(entity)) return false;
  seen.add(entity);
  if (h.props.get(entity)) return true;
  return (h.bases.get(entity) ?? []).some((b) => /^ISoft\w*Delet/.test(b) || isSoftCSharp(b, h, seen));
}

/** Tên biến kho dữ liệu trong C#: `IRepository<User> _userRepository`, `DbSet<User> Users`. */
function repoVariables(src) {
  const out = [];
  for (const m of src.matchAll(/\b(?:I\w*Repository|DbSet|IQueryable|Repository)<(\w+)>\s+(\w+)/g)) out.push([m[2], m[1]]);
  return out;
}

/** Tên hàm bao quanh dòng i (lùi tối đa 80 dòng). */
function enclosingName(lines, i) {
  for (let k = i; k >= Math.max(0, i - 80); k--) {
    const m = /\b(?:public|private|protected|internal|async|def|function|static)\b[^=;(]*?\b(\w+)\s*\(/.exec(lines[k]);
    if (m && !/^(if|for|foreach|while|switch|using|catch|return|await|new)$/.test(m[1])) return m[1];
  }
  return '';
}

/**
 * @param {string} root thư mục mã nguồn
 * @returns {{ bang: object[], caiDatThoiHan: object[], khuNhanDang: object[], diemXoa: object[], tomTat: object }}
 */
export function retention(root) {
  const rows = inventory(root).filter((r) => !r.audit);
  const tables = new Map();
  for (const r of rows) {
    const k = `${r.module}.${r.entity}`;
    const t = tables.get(k) ?? { module: r.module, table: r.table, entity: r.entity, file: r.file, cot: [], nhayCam: false };
    t.cot.push(r.column);
    if (r.muc === 'nhay-cam') t.nhayCam = true;
    tables.set(k, t);
  }
  const entities = new Set([...tables.values()].map((t) => t.entity));
  const lower = new Map([...entities].map((e) => [e.toLowerCase(), e]));
  /** "Users" / "users" / "categories" / "userRepository" ⇒ entity. */
  const entityOf = (n) => lower.get(n.toLowerCase()) ?? lower.get(n.toLowerCase().replace(/ies$/, 'y')) ?? lower.get(n.toLowerCase().replace(/e?s$/, '')) ?? null;
  const tableNames = new Map([...tables.values()].map((t) => [t.table.toLowerCase(), t.entity]));

  const files = [...walk(root, new Set([...CODE_EXT, ...CONFIG_EXT]))];
  const csFiles = files.filter((f) => f.endsWith('.cs'));
  const h = csharpHierarchy(csFiles);

  /** entity → [{ file, line, kieu: 'xoa-that' | 'don-theo-han', ham }] */
  const hard = new Map();
  const push = (entity, hit) => { if (entities.has(entity)) (hard.get(entity) ?? hard.set(entity, []).get(entity)).push(hit); };
  const caiDatThoiHan = [];
  const khuNhanDang = [];
  const diemXoa = [];
  const softFiles = new Map(); // tệp → nội dung, cho entity không phải C#

  for (const f of files) {
    const src = readSafe(f);
    if (src === null) continue;
    const rel = relative(root, f);
    const lines = src.split('\n');
    if (CONFIG_EXT.has(f.slice(f.lastIndexOf('.')).toLowerCase())) {
      lines.forEach((l, i) => { const m = RETENTION_SETTING.exec(l); if (m && RETENTION_UNIT.test(m[1])) caiDatThoiHan.push({ ten: m[1], file: rel, line: i + 1 }); });
      continue;
    }
    if (SOFT_MARK.test(src)) softFiles.set(f, src);
    const jobFile = JOB_FILE.test(src) || JOB_NAME.test(f);
    const vars = f.endsWith('.cs') ? repoVariables(src) : [];
    const varMap = new Map(vars);
    // biến kho nối thẳng tới động từ xóa qua chuỗi thành viên: _repo.Table.IgnoreQueryFilters().Where(..).ExecuteDeleteAsync(
    const varRe = vars.length ? new RegExp(`\\b(${vars.map(([v]) => esc(v)).join('|')})(?:\\s*\\.\\s*\\w+\\s*(?:<[^>;]*>)?\\s*(?:\\([^;]*?\\))?)*?\\s*\\.\\s*(${HARD_VERB_CS})\\s*\\(`) : null;
    const isSql = f.endsWith('.sql');
    const script = isSql && /[\\/](Database|db|scripts?|migrations?|seed\w*)[\\/]/i.test(f);

    // Job chỉ chạy khi có công tắc: `if (!options.Enabled) return;` và công tắc đó không mặc định bật ⇒ "có job nhưng tắt mặc định".
    const gated = /if\s*\(\s*!\s*[\w.]*\bEnabled\s*\)\s*return/.test(src);
    const defaultOff = gated && !/\bEnabled\s*\{\s*get;\s*(?:init|set);\s*\}\s*=\s*true/.test(src);
    // Hàm xóa tổng quát `Remove<T>(IRepository<T> repo, …)` xóa qua tham số repo; nơi gọi truyền kho cụ thể, nên phải lần theo lời gọi.
    const helpers = [];
    if (f.endsWith('.cs')) {
      for (const m of src.matchAll(/\b(\w+)\s*<\s*(\w+)\s*>\s*\(\s*(?:this\s+)?(?:I\w*Repository|DbSet)\s*<\s*\2\s*>\s+(\w+)/g)) {
        const body = bodyOf(src, m.index);
        if (body && new RegExp(`\\b${m[3]}\\b[\\s\\S]{0,500}?\\.\\s*(?:${HARD_VERB_CS})\\s*\\(`).test(body)) helpers.push(m[1]);
      }
      for (const name of new Set(helpers)) {
        lines.forEach((line, i) => {
          if (/^\s*(\/\/|\*)/.test(line)) return;
          const call = new RegExp(`\\b${name}\\s*\\(\\s*(\\w+)\\s*[,)]`).exec(line);
          const entity = call ? varMap.get(call[1]) : null;
          if (!entity) return;
          const ham = enclosingName(lines, i);
          push(entity, { file: rel, line: i + 1, kieu: jobFile || PURGE_NAME.test(ham) || PURGE_NAME.test(f) ? 'don-theo-han' : 'xoa-that', ham, module: moduleOf(f), tatMacDinh: defaultOff });
        });
      }
    }

    lines.forEach((line, i) => {
      if (/^\s*(\/\/|\*|#|--)/.test(line)) return;
      if (!HARD_LINE.test(line)) return;
      // Một câu lệnh có thể trải nhiều dòng (repo.Table\n.Where(..)\n.ExecuteDeleteAsync()): lùi tới ; { } trước đó.
      let k = i;
      while (k > 0 && i - k < 12 && !/[;{}]\s*$/.test(lines[k - 1].trim())) k--;
      const stmt = lines.slice(k, i + 1).join(' ');
      const hits = [];
      if (varRe) { const m = varRe.exec(stmt); if (m) hits.push(varMap.get(m[1])); }
      // Set<User>().Remove / Set<User>().Where(...).ExecuteDelete
      for (const m of stmt.matchAll(new RegExp(`Set<(\\w+)>\\(\\)[^;]*?\\.(${HARD_VERB_CS})\\s*\\(`, 'g'))) hits.push(m[1]);
      // context.Users.Remove(  /  db.Users.Where(..).ExecuteDeleteAsync(
      for (const m of stmt.matchAll(/\b(?:_?\w*[cC]ontext|_?db\w*|this)\s*\.\s*(\w+)\b[^;{}]*?\.\s*(?:Remove|RemoveRange|ExecuteDelete\w*)\s*\(/g)) { const e = entityOf(m[1]); if (e) hits.push(e); }
      // SQL: DELETE FROM [dbo].[Users] / TRUNCATE TABLE — chỉ dạng có FROM, đúng kiểu từ khoá (tránh chữ "Delete user" trong chuỗi)
      for (const m of stmt.matchAll(/\b(?:DELETE\s+(?:TOP\s*\(\s*\w+\s*\)\s+)?FROM|delete\s+from|TRUNCATE\s+TABLE)\s+(?:\[?\w+\]?\.)?\[?(\w+)\]?/g)) {
        const e = tableNames.get(m[1].toLowerCase()) ?? entityOf(m[1]);
        if (e) hits.push(e);
      }
      // Prisma / TypeORM / Sequelize / Django: prisma.user.delete(  userRepository.delete(  User.destroy(  User.objects…delete()
      if (!f.endsWith('.cs') && !isSql) {
        for (const m of stmt.matchAll(/\b(\w+)\s*\.\s*(?:objects\b[^;]*?\.|where\([^;]*?\)\s*\.)?(?:delete|deleteMany|remove|destroy|delete_many)\s*\(/gi)) {
          const e = entityOf(m[1].replace(/(Repository|Repo|Model)$/i, ''));
          if (e && !/paranoid/.test(stmt)) hits.push(e);
        }
      }
      if (!hits.length) return;
      const ham = enclosingName(lines, i);
      const kieu = script ? 'script' : jobFile || PURGE_NAME.test(ham) || PURGE_NAME.test(f) ? 'don-theo-han' : 'xoa-that';
      for (const e of new Set(hits)) push(e, { file: rel, line: i + 1, kieu, ham, module: moduleOf(f), tatMacDinh: defaultOff });
    });

    lines.forEach((l, i) => {
      if (/^\s*(\/\/|\*|#|--)/.test(l)) return;
      const r = RETENTION_SETTING.exec(l);
      if (r && RETENTION_UNIT.test(r[1]) && /[=:]|\b(int|long|TimeSpan)\b/.test(l)) caiDatThoiHan.push({ ten: r[1], file: rel, line: i + 1 });
      const a = ANONYMIZE.exec(l);
      if (a) khuNhanDang.push({ ten: a[0], file: rel, line: i + 1 });
      const e = ERASURE_ENDPOINT.exec(l);
      if (e && /Controller|routes?|api|views|handler/i.test(f)) diemXoa.push({ ten: e[0], file: rel, line: i + 1 });
    });
  }

  const softOther = (t) => {
    const src = softFiles.get(t.file);
    return !!src && new RegExp(`\\b${esc(t.entity)}\\b`).test(src);
  };

  // Cùng tên entity ở nhiều module (User, ActivityLogs…): chỉ nhận bằng chứng trong đúng module, không gộp chéo.
  const modulesOf = new Map();
  for (const t of tables.values()) modulesOf.set(t.entity, (modulesOf.get(t.entity) ?? 0) + 1);

  const bang = [...tables.values()].map((t) => {
    const xoaMem = t.file.endsWith('.cs') ? isSoftCSharp(t.entity, h) : softOther(t);
    const all = hard.get(t.entity) ?? [];
    const hits = modulesOf.get(t.entity) > 1 ? all.filter((x) => x.module === t.module) : all;
    const don = hits.filter((x) => x.kieu === 'don-theo-han');
    const that = hits.filter((x) => x.kieu === 'xoa-that');
    const script = hits.filter((x) => x.kieu === 'script');
    const tinhTrang = don.length ? 'co-don-theo-han' : that.length ? 'xoa-that-thu-cong' : xoaMem ? 'chi-xoa-mem' : 'chua-thay-xoa';
    return {
      module: t.module, table: t.table, entity: t.entity, file: relative(root, t.file),
      soCot: t.cot.length, cot: t.cot, nhayCam: t.nhayCam, xoaMem, tinhTrang,
      // có job dọn nhưng job chỉ chạy khi bật công tắc và công tắc mặc định tắt: dữ liệu vẫn nằm đó cho tới khi ai đó bật
      tatMacDinh: don.length > 0 && don.every((x) => x.tatMacDinh),
      // script SQL vận hành (Database/, migrations/) chỉ ghi kèm: chạy tay một lần, không phải cơ chế xóa
      bangChung: [...don, ...that, ...script].slice(0, 5).map(({ module, tatMacDinh, ...x }) => x),
    };
  }).sort((a, b) => RANK[a.tinhTrang] - RANK[b.tinhTrang] || Number(b.nhayCam) - Number(a.nhayCam) || b.soCot - a.soCot);

  const dedupe = (list) => [...new Map(list.map((x) => [`${x.ten}|${x.file}`, x])).values()];
  const count = (s) => bang.filter((b) => b.tinhTrang === s).length;
  return {
    bang,
    caiDatThoiHan: dedupe(caiDatThoiHan),
    khuNhanDang: dedupe(khuNhanDang),
    diemXoa: dedupe(diemXoa),
    tomTat: {
      bang: bang.length,
      chiXoaMem: count('chi-xoa-mem'),
      chuaThayXoa: count('chua-thay-xoa'),
      xoaThatThuCong: count('xoa-that-thu-cong'),
      coDonTheoHan: count('co-don-theo-han'),
      donTatMacDinh: bang.filter((b) => b.tatMacDinh).length,
      nhayCamKhongDon: bang.filter((b) => b.nhayCam && b.tinhTrang !== 'co-don-theo-han').length,
    },
  };
}

const RANK = { 'chi-xoa-mem': 0, 'chua-thay-xoa': 1, 'xoa-that-thu-cong': 2, 'co-don-theo-han': 3 };

export const TINH_TRANG = {
  'chi-xoa-mem': 'Chỉ xóa mềm (IsDeleted), không thấy xóa thật',
  'chua-thay-xoa': 'Không thấy thao tác xóa nào',
  'xoa-that-thu-cong': 'Có xóa thật khi người dùng xóa, không thấy job dọn theo thời hạn',
  'co-don-theo-han': 'Có job / hàm dọn theo thời hạn',
};

/** Căn cứ trích cho từng nhận định (khoá trong kho điều khoản). */
export const CAN_CU = {
  xoaKhiHetHan: 'L91.dieu-14',
  luuQuaHan: 'ND330.nguyen-tac-xu-ly.vi-pham',
  yeuCauXoa: 'ND356.dieu-5',
  phatYeuCauXoa: 'ND330.dieu-44',
};

/** Đoạn văn cho Mẫu 10 mục 5 / 6: bằng chứng máy, không thay chính sách. */
export function retentionEvidence(r, muc) {
  if (!r) return null;
  const t = r.tomTat;
  if (muc === 'luu-tru') {
    const lines = [`*Theo mã nguồn (máy đọc, cần xác nhận):* ${t.bang} bảng có dữ liệu cá nhân; ${t.coDonTheoHan} bảng có job / hàm dọn theo thời hạn.`];
    const names = [...new Set(r.caiDatThoiHan.map((x) => x.ten))];
    if (names.length) lines.push(`Cài đặt thời hạn lưu tìm thấy: ${names.slice(0, 6).map((x) => `\`${x}\``).join(', ')}${names.length > 6 ? ` (+${names.length - 6})` : ''}.`);
    else lines.push('Không thấy cài đặt thời hạn lưu (Retention / KeepDays / TTL…) trong mã và cấu hình.');
    return lines.join(' ');
  }
  const don = r.bang.filter((b) => b.tinhTrang === 'co-don-theo-han').map((b) => b.table);
  const lines = [`*Theo mã nguồn (máy đọc, cần xác nhận):* ${t.chiXoaMem} bảng chỉ xóa mềm (dữ liệu vẫn nằm trong cơ sở dữ liệu), ${t.chuaThayXoa} bảng không thấy thao tác xóa, ${t.xoaThatThuCong} bảng xóa thật khi người dùng xóa, ${t.coDonTheoHan} bảng có job dọn${don.length ? ` (${don.slice(0, 5).join(', ')}${don.length > 5 ? '…' : ''})` : ''}.`];
  lines.push(r.diemXoa.length ? `Điểm tiếp nhận yêu cầu xóa của chủ thể: ${r.diemXoa.slice(0, 3).map((x) => `\`${x.ten}\``).join(', ')}.` : 'Không thấy chức năng tiếp nhận yêu cầu xóa dữ liệu của chủ thể.');
  if (r.khuNhanDang.length) lines.push(`Có thao tác khử nhận dạng: ${[...new Set(r.khuNhanDang.map((x) => x.ten))].slice(0, 3).map((x) => `\`${x}\``).join(', ')}.`);
  return lines.join(' ');
}
