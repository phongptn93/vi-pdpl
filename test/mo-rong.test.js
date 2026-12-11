import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readPrisma, readTypeOrm, readJpa, readDjango, readSqlAlchemy } from '../src/orm.js';
import { classify, inventory } from '../src/inventory.js';
import { fieldsIn, thuThap } from '../src/thu-thap.js';
import { goiAi } from '../src/goi-ai.js';
import { nghiaVu, renderSuCo } from '../src/su-co.js';
import { renderForm, orgFiller } from '../src/forms.js';
import { LAW } from '../src/law/index.js';

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'vi-pdpl-x-'));
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(join(dir, p, '..'), { recursive: true });
    writeFileSync(join(dir, p), c);
  }
  return dir;
}
const cols = (rows) => rows.map((r) => `${r.table}.${r.column}`);

// ── Bộ phân loại: các báo nhầm đã gặp trên mã thật ───────────────────────────
test('classify: không báo nhầm AiRiskClass (iris), Race (race condition), luong (lượng)', () => {
  assert.equal(classify('AiRiskClass'), null);
  assert.equal(classify('Race'), null);
  assert.equal(classify('luong'), null);
  assert.equal(classify('FingerprintHash'), null); // băm nội dung tệp
  assert.equal(classify('Iris').diem, 'đ');
  assert.equal(classify('Ethnicity').diem, 'a');
  assert.equal(classify('SenderName').loai, 'Họ tên');
});

// ── ORM ───────────────────────────────────────────────────────────────────────
test('Prisma: model, @@map, bỏ quan hệ', () => {
  const r = readPrisma('model Employee {\n  id Int @id\n  fullName String\n  phone String?\n  dept Department @relation(fields: [deptId], references: [id])\n  @@map("nhan_vien")\n}');
  assert.deepEqual(cols(r), ['nhan_vien.id', 'nhan_vien.fullName', 'nhan_vien.phone']);
});

test('TypeORM: @Entity(tên) + @Column', () => {
  const r = readTypeOrm("@Entity('customers')\nexport class Customer {\n  @PrimaryGeneratedColumn() id: number;\n  @Column({ length: 100 }) email: string;\n  @Column()\n  dateOfBirth?: Date;\n  @OneToMany(() => Order, o => o.c) orders: Order[];\n}");
  assert.deepEqual(cols(r), ['customers.id', 'customers.email', 'customers.dateOfBirth']);
});

test('JPA: @Table, @Column(name), bỏ quan hệ', () => {
  const r = readJpa('@Entity\n@Table(name = "users")\npublic class User {\n  @Id private Long id;\n  @Column(name = "phone_number") private String phone;\n  private LocalDate birthDate;\n  @ManyToOne private Department department;\n  private List<Role> roles;\n}');
  assert.deepEqual(cols(r), ['users.id', 'users.phone_number', 'users.birthDate']);
});

test('Django + SQLAlchemy', () => {
  const dj = readDjango('class Patient(models.Model):\n    full_name = models.CharField(max_length=100)\n    blood_type = models.CharField(max_length=3)\n    doctor = models.ForeignKey(Doctor, on_delete=models.CASCADE)\n    class Meta:\n        db_table = "benh_nhan"\n');
  assert.deepEqual(cols(dj), ['benh_nhan.full_name', 'benh_nhan.blood_type']);
  const sa = readSqlAlchemy("class Staff(Base):\n    __tablename__ = 'staff'\n    id = Column(Integer, primary_key=True)\n    email: Mapped[str] = mapped_column(String(100))\n    salary = Column(Numeric)\n");
  assert.deepEqual(cols(sa), ['staff.id', 'staff.email', 'staff.salary']);
});

test('inventory gộp mọi ORM, phân loại chung', () => {
  const dir = fixture({
    'api/prisma/schema.prisma': 'model User {\n  id Int @id\n  email String\n  latitude Float\n}',
    'svc/models.py': 'class Patient(models.Model):\n    blood_type = models.CharField(max_length=3)\n',
  });
  const rows = inventory(dir);
  assert.deepEqual(rows.map((r) => `${r.column}:${r.muc}${r.diem ? `/${r.diem}` : ''}`).sort(), ['blood_type:nhay-cam/d', 'email:co-ban', 'latitude:nhay-cam/h']);
});

// ── Thu thập trên giao diện ───────────────────────────────────────────────────
test('fieldsIn: template, FormGroup, metadata', () => {
  const f = fieldsIn(`<input formControlName="phoneNumber"><input [(ngModel)]="model.email">
    this.frm = this.fb.group({ fullName: ['', Validators.required], note: [''] });
    const fields = [{ name: 'birthDate', label: 'DOB', type: 'date' }, { name: 'x' }];`);
  assert.deepEqual(f.map((x) => `${x.name}:${x.via}`), ['phoneNumber:formControlName', 'email:ngModel', 'fullName:FormGroup', 'note:FormGroup', 'birthDate:metadata']);
});

test('thuThap: màn người dùng, camera, tải tệp (chỉ trong template); bỏ nhóm / vai trò', () => {
  const dir = fixture({
    'app/users/user-detail.component.html': '<input formControlName="name"><input formControlName="phoneNumber"><input type="file" accept="image/*">',
    'app/user-groups/user-groups-detail.component.ts': 'this.frm = new FormGroup({ name: new FormControl() });',
    'app/scan/scanner.component.ts': 'navigator.mediaDevices.getUserMedia({ video: true })',
    'app/models/file.model.ts': "import { FileUpload } from './x'; export interface A { fileUpload: FileUpload }",
    'app/map/tracker.component.ts': 'navigator.geolocation.watchPosition(cb)',
  });
  const r = thuThap(dir);
  const by = (s) => r.filter((x) => x.screen.includes(s)).map((x) => x.loai).sort();
  assert.deepEqual(by('user-detail'), ['Họ tên', 'Liên lạc (điện thoại)', 'Tải tệp lên']);
  assert.deepEqual(by('user-groups'), []);
  assert.deepEqual(by('scanner'), ['Camera (có thể chụp hình ảnh cá nhân)']);
  assert.deepEqual(by('file.model'), []);
  assert.equal(r.find((x) => x.screen.includes('tracker')).diem, 'h');
});

// ── Gọi AI ────────────────────────────────────────────────────────────────────
test('goiAi: lần qua interface tới chỗ ghép tên người gửi; hàm chỉ che bí mật không tính', () => {
  const dir = fixture({
    'Gateway/OpenAiAdapter.cs': 'public class OpenAiAdapter : ILlmAdapter { const string U = "https://api.openai.com/v1"; object Img(x) => new { type = "image_url" }; }',
    'Gateway/ILlmAdapter.cs': 'public interface ILlmAdapter { }',
    'Gateway/LlmGateway.cs': 'public class LlmGateway : ILlmGateway { public LlmGateway(ILlmAdapter a) {} }',
    'Gateway/ILlmGateway.cs': 'public interface ILlmGateway { }',
    'Channels/InboundService.cs': 'public class InboundService { ILlmGateway g; string Build(Msg m) => $"[{m.SenderName}]: {m.Text} {m.PhoneNumber}"; string L(string j) => SecretRedactor.Redact(j); }',
    'Engine/SecretRedactor.cs': 'public static class SecretRedactor { static Regex R = new("(apikey|token|password)"); public static string Redact(string json) => R.Replace(json, "***"); }',
    'Other/Unrelated.cs': 'public class Unrelated { string FullName; }',
  });
  const r = goiAi(dir, { depth: 4 });
  assert.deepEqual(r.diemGoi.map((d) => d.file.replace(/\\/g, '/')), ['Gateway/OpenAiAdapter.cs']);
  assert.equal(r.multimodal, true);
  const names = r.dinhDanh.map((i) => i.name);
  assert.ok(names.includes('SenderName') && names.includes('PhoneNumber'), names.join(','));
  assert.ok(!r.dinhDanh.some((i) => /Unrelated/.test(i.file)), 'không kéo tệp không liên quan');
  assert.equal(r.hamChe.find((h) => h.name === 'Redact').loai, 'bi-mat');
  assert.equal(r.coCheDuLieuCaNhan, false);
});

// ── Sự cố ─────────────────────────────────────────────────────────────────────
test('su-co: bên xử lý không có đồng hồ 72 giờ riêng; bên kiểm soát có', () => {
  const t0 = new Date(2026, 11, 8, 9, 30);
  const xl = nghiaVu({ phatHien: t0, vaiTro: 'xu-ly', now: t0 });
  assert.ok(xl.items.every((i) => i.han === null));
  assert.match(xl.items[0].viec, /KỊP THỜI cho bên kiểm soát/);
  const ks = nghiaVu({ phatHien: t0, vaiTro: 'kiem-soat', now: t0 });
  assert.equal(ks.items[0].han.getTime() - t0.getTime(), 72 * 3_600_000);
  assert.ok(ks.items.some((i) => /biên bản/.test(i.viec)));
});

test('su-co: vị trí / sinh trắc ⇒ báo chủ thể 72 giờ + lưu 5 năm; tài chính ⇒ NĐ 356 Điều 8', () => {
  const t0 = new Date(2026, 11, 8, 9, 30);
  const v = nghiaVu({ phatHien: t0, vaiTro: 'kiem-soat', loaiDuLieu: ['vi-tri'], now: t0 });
  assert.ok(v.items.some((i) => /CHỦ THỂ/.test(i.viec) && i.han));
  assert.ok(v.items.some((i) => /5 năm/.test(i.viec)));
  const tc = nghiaVu({ phatHien: t0, vaiTro: 'kiem-soat', loaiDuLieu: ['tai-chinh'], now: t0 });
  assert.ok(tc.items.some((i) => i.canCu.includes('ND356.lo-mat-du-lieu.72-gio')));
  for (const it of [...v.items, ...tc.items]) for (const k of it.canCu) assert.ok(LAW[k], k);
});

test('su-co: quá hạn hiện cảnh báo; Mẫu 08 điền tổ chức + hành vi', () => {
  const md = renderSuCo({ phatHien: new Date(2026, 11, 1, 8, 0), vaiTro: 'kiem-soat', now: new Date(2026, 11, 8, 8, 0),
    khaiBao: { toChuc: { ten: 'Công ty A' } }, moTa: { hanhVi: 'Lộ bảng khách hàng' } });
  assert.match(md, /đã quá hạn 96 giờ/);
  assert.match(md, /Tên tổ chức, doanh nghiệp: Công ty A/);
  assert.match(md, /Hành vi: Lộ bảng khách hàng/);
  assert.match(md, /Mẫu số 08/);
});

test('forms: thư thông báo nộp hồ sơ Mẫu 02a điền tên tổ chức', () => {
  const md = renderForm('02a', orgFiller({ toChuc: { ten: 'Công ty A', maSoThue: '0312345678' } }));
  assert.match(md, /Mẫu số 02a/);
  assert.match(md, /Công ty A/);
});

// ── Bước che: phân loại theo thân hàm, và nằm ở lớp cổng gọi XUỐNG ───────────────────
const GATEWAY_FILES = {
  'Gateway/OpenAiAdapter.cs': 'public class OpenAiAdapter : ILlmAdapter { const string U = "https://api.openai.com/v1"; }',
  'Gateway/ILlmAdapter.cs': 'public interface ILlmAdapter { }',
  'Gateway/ILlmGateway.cs': 'public interface ILlmGateway { }',
  'Channels/InboundService.cs': 'public class InboundService { ILlmGateway g; string Build(Msg m) => $"{m.SenderName} {m.PhoneNumber}"; }',
};

test('goiAi: hàm tên có "Mask" nhưng chỉ gắn thẻ theo dõi thì không được tính là che dữ liệu cá nhân', () => {
  const dir = fixture({
    ...GATEWAY_FILES,
    // file nhắc tới "pii", "phone" ở chỗ khác — chữ có mặt trong tệp không làm hàm này che gì
    'Gateway/LlmGateway.cs': 'public class LlmGateway : ILlmGateway { LlmGateway(ILlmAdapter a) {} string phone; void TagMasked(Session pii) { Activity.Current?.SetTag("masked", pii.Count); } }',
  });
  const r = goiAi(dir, { depth: 4 });
  assert.notEqual(r.hamChe.find((h) => h.name === 'TagMasked')?.loai, 'ca-nhan');
  assert.equal(r.coCheDuLieuCaNhan, false);
});

test('goiAi: bộ che nằm ở lớp mà cổng gọi xuống (được tiêm vào) vẫn được nhận, kể cả tên Tokenize', () => {
  const dir = fixture({
    ...GATEWAY_FILES,
    'Gateway/LlmGateway.cs': 'public class LlmGateway : ILlmGateway { LlmGateway(ILlmAdapter a, IPiiGuard guard) {} }',
    'Privacy/IPiiGuard.cs': 'public interface IPiiGuard { }',
    'Privacy/PiiGuard.cs': 'public class PiiGuard : IPiiGuard { static Regex EmailRe = new("[a-z]+@[a-z.]+"); public string Tokenize(string text) { return EmailRe.Replace(text, "[EMAIL_1]"); } }',
  });
  const r = goiAi(dir, { depth: 4 });
  assert.equal(r.hamChe.find((h) => h.name === 'Tokenize')?.loai, 'ca-nhan');
  assert.equal(r.coCheDuLieuCaNhan, true);
});

test('goiAi: lớp có tên chứa Tokenize không bị tính như một hàm che', () => {
  const dir = fixture({
    ...GATEWAY_FILES,
    'Gateway/LlmGateway.cs': 'public class LlmGateway : ILlmGateway { LlmGateway(ILlmAdapter a, PiiTokenizer t) { var x = new PiiTokenizer(); } }',
    'Privacy/PiiTokenizer.cs': 'public class PiiTokenizer { }',
  });
  assert.ok(!goiAi(dir, { depth: 4 }).hamChe.some((h) => h.name === 'PiiTokenizer'));
});
