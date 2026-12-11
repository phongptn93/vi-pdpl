import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { retention, retentionEvidence, CAN_CU } from '../src/retention.js';
import { renderMau } from '../src/mau.js';
import { LAW } from '../src/law/index.js';

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'vi-pdpl-ret-'));
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(join(dir, p, '..'), { recursive: true });
    writeFileSync(join(dir, p), c);
  }
  return dir;
}
const status = (r) => Object.fromEntries(r.bang.map((b) => [b.entity, b.tinhTrang]));

const CS = {
  'Plugins/App/Entities/Base.cs': 'public interface ISoftDeletedEntity { bool IsDeleted { get; set; } }\npublic abstract class SoftEntity : BaseEntity, ISoftDeletedEntity { public bool IsDeleted { get; set; } }',
  // xóa mềm qua lớp cha
  'Plugins/App/Entities/Customer.cs': 'public class Customer : SoftEntity { public string FullName { get; set; } public string PhoneNumber { get; set; } }',
  // không có xóa nào
  'Plugins/App/Entities/LoginLog.cs': 'public class LoginLog : BaseEntity { public string IpAddress { get; set; } public string UserAgent { get; set; } public string Email { get; set; } }',
  // xóa thật khi người dùng xóa
  'Plugins/App/Entities/Contact.cs': 'public class Contact : BaseEntity { public string Email { get; set; } }',
  // có job dọn, gọi xóa trải nhiều dòng
  'Plugins/App/Entities/ChatMessage.cs': 'public class ChatMessage : BaseEntity { public string SenderPhone { get; set; } }',
  'Plugins/App/Services/ContactService.cs': `public class ContactService {
  private readonly IRepository<Contact> _contactRepository;
  private readonly IQueryable<Customer> q;
  public async Task DeleteAsync(Contact c)
  {
    if (q.Any()) await _contactRepository.DeleteAsync(c);
  }
}`,
  'Plugins/App/Services/ChatPurgeJob.cs': `[AutomaticRetry(Attempts = 0)]
public class ChatPurgeJob {
  private readonly IRepository<ChatMessage> _messageRepository;
  public const int RetentionDays = 90;
  private async Task<int> PurgeAsync(DateTime cutoff)
  {
    return await _messageRepository.Table
        .IgnoreQueryFilters()
        .Where(x => x.CreatedDate < cutoff)
        .ExecuteDeleteAsync();
  }
}`,
  // chuỗi chứa chữ "Delete" không phải câu SQL
  'Database/seed.sql': "INSERT INTO Permission VALUES (N'Customer.Update', N'Create/Update/Delete customer');",
};

test('retention C#: xóa mềm qua lớp cha, xóa thật, job dọn nhiều dòng, không thấy xóa', () => {
  const r = retention(fixture(CS));
  const s = status(r);
  assert.equal(s.Customer, 'chi-xoa-mem');
  assert.equal(s.LoginLog, 'chua-thay-xoa');
  assert.equal(s.Contact, 'xoa-that-thu-cong');
  assert.equal(s.ChatMessage, 'co-don-theo-han');
  assert.equal(r.bang.find((b) => b.entity === 'ChatMessage').bangChung[0].ham, 'PurgeAsync');
  assert.ok(r.caiDatThoiHan.some((x) => x.ten === 'RetentionDays'));
});

test('retention: không gán nhầm bằng chứng cho biến đứng trước trong câu, không coi chuỗi "Delete customer" là SQL', () => {
  const r = retention(fixture(CS));
  // `q` (IQueryable<Customer>) đứng trước `_contactRepository.DeleteAsync` trong cùng câu
  assert.equal(r.bang.find((b) => b.entity === 'Customer').bangChung.length, 0);
});

test('retention: cùng tên entity ở hai module ⇒ bằng chứng không gộp chéo', () => {
  const r = retention(fixture({
    'Plugins/A/Entities/User.cs': 'public class User : BaseEntity { public string Email { get; set; } }',
    'Plugins/B/Entities/User.cs': 'public class User : BaseEntity { public string Email { get; set; } }',
    'Plugins/A/Services/UserService.cs': 'public class S { private readonly IRepository<User> _users; public async Task D(User u) { await _users.DeleteAsync(u); } }',
  }));
  const by = Object.fromEntries(r.bang.map((b) => [b.module, b.tinhTrang]));
  assert.equal(by.A, 'xoa-that-thu-cong');
  assert.equal(by.B, 'chua-thay-xoa');
});

test('retention: Prisma deleteMany trong job cron, Django xóa mềm, SQL DELETE FROM', () => {
  const r = retention(fixture({
    'prisma/schema.prisma': 'model Session {\n  id Int @id\n  email String\n  ipAddress String\n}\nmodel Profile {\n  id Int @id\n  phone String\n  deletedAt DateTime?\n}',
    'src/jobs/cleanup.ts': "import cron from 'node-cron';\ncron.schedule('0 3 * * *', async () => {\n  await prisma.session.deleteMany({ where: { createdAt: { lt: cutoff } } });\n});",
    'app/models.py': 'class Member(models.Model):\n    phone_number = models.CharField(max_length=20)\n    is_deleted = models.BooleanField(default=False)\n',
    'src/admin/purge.sql': 'DELETE FROM [dbo].[Profile] WHERE deletedAt < DATEADD(day, -30, GETDATE());',
  }));
  const s = status(r);
  assert.equal(s.Session, 'co-don-theo-han');
  assert.equal(s.Member, 'chi-xoa-mem');
  assert.equal(s.Profile, 'co-don-theo-han', 'tệp purge.sql ngoài thư mục Database/ ⇒ tính là dọn');
});

test('retention: điểm tiếp nhận yêu cầu xóa, không bắt nhầm DeleteMemoryAsync', () => {
  const r = retention(fixture({
    'Plugins/App/Entities/User.cs': 'public class User : BaseEntity { public string Email { get; set; } }',
    'Plugins/App/Controllers/AccountController.cs': 'public class AccountController { public Task DeleteMyAccountAsync() => null; public Task DeleteMemoryAsync() => null; }',
  }));
  assert.deepEqual(r.diemXoa.map((x) => x.ten), ['DeleteMyAccountAsync']);
});

test('retention: căn cứ trích dẫn có trong kho', () => {
  for (const k of Object.values(CAN_CU)) assert.ok(LAW[k], `thiếu ${k}`);
});

test('dpia Mẫu 10: mục lưu trữ / xóa hủy kèm bằng chứng từ mã nguồn, vẫn giữ ô cần bổ sung chính sách', () => {
  const r = retention(fixture(CS));
  const md = renderMau('10', { version: 1, inventory: [], providers: [] }, null, { ngay: '2026-12-09', retention: r });
  const sec = (re) => md.slice(md.search(re), md.search(re) + 900);
  const luuTru = sec(/Nội dung quy định về việc lưu trữ/);
  const xoaHuy = sec(/Nội dung quy định về việc xóa, hủy/);
  assert.match(luuTru, /\[CẦN BỔ SUNG\]/, 'bằng chứng máy không thay chính sách lưu trữ');
  assert.match(luuTru, /Theo mã nguồn \(máy đọc, cần xác nhận\):\* 4 bảng/);
  assert.match(xoaHuy, /1 bảng chỉ xóa mềm/);
  assert.doesNotMatch(renderMau('10', { version: 1, inventory: [], providers: [] }, null, { ngay: '2026-12-09' }), /Theo mã nguồn \(máy đọc/);
  assert.match(retentionEvidence(r, 'xoa-huy'), /Không thấy chức năng tiếp nhận yêu cầu xóa/);
});

test('retention: hàm xóa tổng quát Remove<T>(IRepository<T>) được lần theo lời gọi; job có công tắc mặc định tắt được ghi rõ', () => {
  const r = retention(fixture({
    'Plugins/App/Entities/Base.cs': 'public interface ISoftDeletedEntity { bool IsDeleted { get; set; } }',
    'Plugins/App/Entities/Member.cs': 'public class Member : BaseEntity, ISoftDeletedEntity { public bool IsDeleted { get; set; } public string Email { get; set; } }',
    'Plugins/App/Entities/Recipient.cs': 'public class Recipient : BaseEntity, ISoftDeletedEntity { public bool IsDeleted { get; set; } public string DisplayName { get; set; } public string Phone { get; set; } }',
    'Plugins/App/Services/PurgeJob.cs': `public sealed class Opts { public bool Enabled { get; init; } }
public class Retention {
  private readonly IRepository<Member> _members;
  private readonly IRepository<Recipient> _recipients;
  private readonly Opts _options;
  public async Task<int> PurgeAsync() {
    if (!_options.Enabled) return 0;
    var n = await RemoveAsync(_members, DateTime.UtcNow);
    n += await RemoveAsync(_recipients, DateTime.UtcNow);
    return n;
  }
  private async Task<int> RemoveAsync<T>(IRepository<T> repository, DateTime cutoff) where T : BaseEntity, ISoftDeletedEntity {
    return await repository.Table
        .IgnoreQueryFilters()
        .Where(x => x.IsDeleted && x.UpdatedDate < cutoff)
        .ExecuteDeleteAsync();
  }
}`,
  }));
  const by = Object.fromEntries(r.bang.map((b) => [b.entity, b]));
  assert.equal(by.Member.tinhTrang, 'co-don-theo-han');
  assert.equal(by.Recipient.tinhTrang, 'co-don-theo-han');
  assert.equal(by.Member.tatMacDinh, true, 'công tắc Enabled không mặc định bật');
  assert.equal(r.tomTat.donTatMacDinh, 2);
});

test('retention: công tắc mặc định BẬT thì không đánh dấu tắt mặc định', () => {
  const r = retention(fixture({
    'Plugins/App/Entities/Base.cs': 'public interface ISoftDeletedEntity { bool IsDeleted { get; set; } }',
    'Plugins/App/Entities/Member.cs': 'public class Member : BaseEntity, ISoftDeletedEntity { public bool IsDeleted { get; set; } public string Email { get; set; } }',
    'Plugins/App/Services/PurgeJob.cs': `public sealed class Opts { public bool Enabled { get; init; } = true; }
public class Retention {
  private readonly IRepository<Member> _members; private readonly Opts _options;
  public async Task<int> PurgeAsync() { if (!_options.Enabled) return 0; return await RemoveAsync(_members); }
  private async Task<int> RemoveAsync<T>(IRepository<T> repository) where T : BaseEntity { return await repository.Table.Where(x => x.IsDeleted).ExecuteDeleteAsync(); }
}`,
  }));
  assert.equal(r.bang.find((b) => b.entity === 'Member').tatMacDinh, false);
});
