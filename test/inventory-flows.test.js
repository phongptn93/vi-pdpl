import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classify, inventory, summarize } from '../src/inventory.js';
import { flows, CAN_CU } from '../src/flows.js';
import { DETECTORS } from '../src/detectors.js';
import { LAW, lawStatus } from '../src/law/index.js';

test('classify: cột cá nhân rõ ràng', () => {
  assert.equal(classify('PhoneNumber').loai, 'Liên lạc (điện thoại)');
  assert.equal(classify('Email').muc, 'co-ban');
  assert.equal(classify('BirthDate').loai, 'Ngày sinh');
  assert.equal(classify('CreatedBy').audit, true);
});

test('classify: nhạy cảm gắn đúng điểm NĐ 356 Điều 4 khoản 1', () => {
  assert.equal(classify('Latitude').diem, 'h');
  assert.equal(classify('BankAccountNumber').diem, 'k');
  assert.equal(classify('Religion').diem, 'b');
  assert.equal(classify('CccdFrontImage').diem, 'i');
  assert.equal(classify('BloodType').diem, 'd');
});

test('classify: không báo nhầm các cột MES quen thuộc', () => {
  for (const c of ['SoLuong', 'Quantity', 'MachineHealth', 'HealthCheckUrl', 'Fingerprint', 'PasswordFormatId', 'SecretExpiresAt', 'IsMobile']) {
    assert.equal(classify(c, { entity: 'WorkOrderImportProfile' }), null, c);
  }
  assert.equal(classify('Name', { entity: 'Machine' }), null);
  assert.equal(classify('Name', { entity: 'UserGroup' }), null);
  assert.equal(classify('Name', { entity: 'UserRole' }), null);
});

test('classify: tên chung chỉ tính ở lớp con người', () => {
  assert.equal(classify('Name', { entity: 'Employee' }).loai, 'Họ tên');
  assert.equal(classify('Fingerprint', { entity: 'Employee' }).diem, 'đ');
  assert.equal(classify('HealthStatus', { entity: 'Worker' }).diem, 'd');
});

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'vi-pdpl-'));
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(join(dir, p, '..'), { recursive: true });
    writeFileSync(join(dir, p), c);
  }
  return dir;
}

test('inventory: đọc entity C# + ToTable + Ignore, bỏ navigation', () => {
  const dir = fixture({
    'Plugins/Demo/Entities/Employee.cs': `namespace X;
public class Employee : BaseEntity
{
    /// <summary>
    /// Họ tên
    /// </summary>
    public string FullName { get; set; }
    public string PhoneNumber { get; set; }
    public decimal? Latitude { get; set; }
    public int GenderId { get; set; }
    public EnumGender Gender => (EnumGender)GenderId;
    public virtual Department Department { get; set; }
    public string CreatedBy { get; set; }
}`,
    'Plugins/Demo/EFMapping/EmployeeMap.cs': `public class EmployeeMap : AppEntityTypeConfiguration<Employee>
{
    public override void Configure(EntityTypeBuilder<Employee> builder)
    {
        builder.ToTable("NhanVien");
        builder.Ignore(u => u.GenderId);
    }
}`,
    'Database/x.sql': 'CREATE TABLE [dbo].[Worker] (\n  [Id] INT,\n  [Cccd] NVARCHAR(12),\n  [Quantity] INT\n)\nGO\n',
  });
  const rows = inventory(dir);
  const cols = rows.map((r) => `${r.table}.${r.column}`).sort();
  assert.deepEqual(cols, ['NhanVien.CreatedBy', 'NhanVien.FullName', 'NhanVien.Latitude', 'NhanVien.PhoneNumber', 'Worker.Cccd']);
  assert.equal(rows.find((r) => r.column === 'FullName').description, 'Họ tên');
  assert.equal(rows[0].module, 'Demo');
  const s = summarize(rows);
  assert.equal(s.tables, 2);
  assert.equal(s.auditTables, 1);
  assert.ok(Object.keys(s.nhayCam)[0].startsWith('h)'));
});

test('flows: nhận nhà cung cấp, bỏ nội bộ, giữ tên miền lạ', () => {
  const dir = fixture({
    'src/Llm.cs': 'const string Url = "https://api.anthropic.com/v1/messages";\nvar z = "https://openapi.zalo.me/v3.0/oa/message";',
    'k8s/cm.yaml': 'API: "http://app-api.app.svc.cluster.local"\nX: "https://tenant.congty.vn"\nY: "https://api.unknown-vendor.com"',
    'docs.cs': '// https://learn.microsoft.com/abc',
  });
  const { providers, unknown } = flows(dir, { internal: ['congty.vn'] });
  assert.deepEqual(providers.map((p) => [p.id, p.xuyenBienGioi]), [['anthropic', 'co'], ['zalo', 'khong']]);
  assert.deepEqual(unknown.map((u) => u.host), ['api.unknown-vendor.com']);
});

test('Kho luật: mỗi mục có nguyên văn, nguồn, ngày đối chiếu', () => {
  for (const l of Object.values(LAW)) {
    assert.ok(l.nguyenVan && l.nguyenVan.length > 20, `${l.key} thiếu nguyên văn`);
    assert.match(l.nguon, /^https:\/\//, `${l.key} thiếu nguồn`);
    assert.match(l.doiChieu, /^\d{4}-\d{2}-\d{2}$/, `${l.key} thiếu ngày đối chiếu`);
    assert.match(l.dieu, /^(Điều \d+|Phụ lục)/, `${l.key} số điều lạ: ${l.dieu}`);
  }
  assert.ok(lawStatus().total >= 80);
});

test('Mọi căn cứ được trích đều có trong kho', () => {
  const keys = [...DETECTORS.flatMap((d) => d.canCu), ...Object.values(CAN_CU).flat(),
    'ND356.nhay-cam.danh-muc', 'L91.xu-phat.xuyen-bien-gioi-5pct', 'L91.xuyen-bien-gioi.mien', 'ND356.xuyen-bien-gioi.mien-dgtd'];
  for (const k of keys) assert.ok(LAW[k], `thiếu ${k}`);
});
