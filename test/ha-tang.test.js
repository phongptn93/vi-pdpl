import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hosting, regionFor } from '../src/hosting.js';
import { diffSnapshots } from '../src/snapshot.js';
import { LAW } from '../src/law/index.js';

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'vi-pdpl-host-'));
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(join(dir, p, '..'), { recursive: true });
    writeFileSync(join(dir, p), c);
  }
  return dir;
}

test('hosting: vùng đám mây đọc từ cấu hình triển khai, kèm nơi đặt', () => {
  const h = hosting(fixture({
    'deploy/cloudrun.yaml': 'env:\n  REGION: asia-southeast1\n',
    'infra/main.tf': 'provider "azurerm" {}\nresource "azurerm_resource_group" "rg" {\n  location = "southeastasia"\n}',
    'k8s/aws.yaml': 'aws:\n  region: ap-southeast-1\n',
  }));
  const by = Object.fromEntries(h.vung.map((v) => [v.vung, v]));
  assert.equal(by['asia-southeast1'].nhaCungCap, 'gcp');
  assert.equal(by['asia-southeast1'].noi, 'Singapore');
  assert.equal(by.southeastasia.nhaCungCap, 'azure');
  assert.equal(by['ap-southeast-1'].nhaCungCap, 'aws');
  assert.ok(h.vung.every((v) => v.trongNuoc === false));
});

test('hosting: chuỗi giống vùng trong đoạn văn không nói về vị trí, hoặc trong mã C#, không bị tính', () => {
  const h = hosting(fixture({
    'docs/readme.yaml': 'title: "chúng tôi bán hàng ở us-east và eastus"\n',
    'Service/Sample.cs': 'var region = "asia-southeast1"; // ví dụ trong mã',
  }));
  assert.deepEqual(h.vung, []);
});

test('hosting: nhà cung cấp trong nước được nhận ra', () => {
  const h = hosting(fixture({ 'deploy/values.yaml': 'registry: registry.viettelidc.com.vn\nregion: hn-1\n' }));
  assert.ok(h.trongNuoc.some((x) => /Viettel/.test(x.ten)));
});

test('hosting: SMTP lấy từ cấu hình, không lấy tên thuộc tính trong mã; mã có gửi thư thì ghi nhận', () => {
  const h = hosting(fixture({
    'config/appsettings.json': '{ "Smtp": { "Host": "smtp.office365.com", "Port": 587 } }\n',
    'k8s/cm.yaml': 'data:\n  Smtp__Host: "smtp.gmail.com"\n',
    'Service/Mailer.cs': 'using var c = new SmtpClient(cfg.SmtpHost, cfg.SmtpPort); var r = x.SmtpHost = c.SmtpHost;',
  }));
  const hosts = h.smtp.map((s) => s.host).sort();
  assert.deepEqual(hosts, ['smtp.gmail.com', 'smtp.office365.com']);
  assert.equal(h.smtp.find((s) => s.host === 'smtp.office365.com').dichVu, 'Microsoft 365 (Exchange Online)');
  assert.equal(h.dungEmail.length, 1);
});

test('regionFor: vùng theo đám mây của dịch vụ', () => {
  const h = hosting(fixture({ 'deploy/a.yaml': 'REGION: asia-southeast1\n' }));
  assert.match(regionFor('cloud-run', h), /asia-southeast1 \(Singapore, Singapore\)/);
  assert.equal(regionFor('azure-sql', h), null);
});

// ── diff: hạ tầng và lưu trữ ──────────────────────────────────────────────────
const SNAP = (over = {}) => ({ version: 1, inventory: [], providers: [], ...over });

test('diff: thêm vùng hạ tầng ngoài lãnh thổ ⇒ phải cập nhật hồ sơ; vùng đã có thì không báo', () => {
  const base = SNAP({ hosting: { vung: [{ nhaCungCap: 'gcp', vung: 'asia-southeast1', quocGia: 'Singapore', trongNuoc: false }], smtp: [] } });
  const cur = SNAP({ hosting: { vung: [
    { nhaCungCap: 'gcp', vung: 'asia-southeast1', quocGia: 'Singapore', trongNuoc: false },
    { nhaCungCap: 'azure', vung: 'westeurope', quocGia: 'Hà Lan', trongNuoc: false },
  ], smtp: [{ host: 'smtp.gmail.com', dichVu: 'Google Workspace (Gmail SMTP)' }] } });
  const items = diffSnapshots(base, cur).items;
  const region = items.find((i) => /westeurope/.test(i.noiDung));
  assert.equal(region.muc, 'can-cap-nhat');
  assert.ok(!items.some((i) => /asia-southeast1/.test(i.noiDung)));
  assert.equal(items.find((i) => /smtp\.gmail\.com/.test(i.noiDung)).muc, 'can-xem');
  for (const i of items) for (const k of i.canCu) assert.ok(LAW[k], `thiếu ${k}`);
});

test('diff: bảng mới chỉ xóa mềm, và bảng mất cơ chế xóa, được báo; ảnh chụp cũ không có mục lưu trữ thì bỏ qua', () => {
  const base = SNAP({ luuTru: [{ module: 'A', table: 'Old', tinhTrang: 'co-don-theo-han' }, { module: 'A', table: 'Keep', tinhTrang: 'co-don-theo-han' }] });
  const cur = SNAP({ luuTru: [
    { module: 'A', table: 'Old', tinhTrang: 'chi-xoa-mem' },
    { module: 'A', table: 'Keep', tinhTrang: 'co-don-theo-han' },
    { module: 'A', table: 'Fresh', tinhTrang: 'chi-xoa-mem' },
    { module: 'A', table: 'Fresh2', tinhTrang: 'co-don-theo-han' },
  ] });
  const items = diffSnapshots(base, cur).items;
  assert.match(items.find((i) => /Bảng mới/.test(i.noiDung)).noiDung, /A\.Fresh(?!2)/);
  assert.ok(!items.some((i) => /Fresh2/.test(i.noiDung)));
  assert.match(items.find((i) => /mất cơ chế xóa/.test(i.noiDung)).noiDung, /A\.Old/);
  assert.deepEqual(diffSnapshots(SNAP(), cur).items.filter((i) => /xóa/.test(i.noiDung)), []);
});
