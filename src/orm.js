// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Đọc mô hình dữ liệu ngoài C# / SQL: Prisma, TypeORM, JPA/Hibernate, Django, SQLAlchemy.
// Mỗi bộ đọc chỉ trích (bảng, cột, kiểu); phân loại dùng chung `classify` để mọi ngôn ngữ cho cùng kết quả.
import { walk, readSafe } from './files.js';

/** Thân khối bắt đầu ngay sau `{` tại `start` (đếm ngoặc). */
function block(src, start) {
  let depth = 1;
  for (let i = start; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(start, i);
  }
  return src.slice(start);
}

/** Thân lớp Python: các dòng thụt sâu hơn dòng `class`. */
function pyBody(src, start) {
  const lines = src.slice(start).split('\n');
  const out = [];
  for (const l of lines.slice(1)) {
    if (l.trim() && !/^\s/.test(l)) break;
    out.push(l);
  }
  return out.join('\n');
}

const snake = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();

// ── Prisma ─────────────────────────────────────────────────────────────────────
const PRISMA_SCALAR = /^(String|Int|BigInt|Float|Decimal|Boolean|DateTime|Json|Bytes)\??(\[\])?$/;
export function readPrisma(src) {
  const out = [];
  for (const m of src.matchAll(/^model\s+(\w+)\s*\{/gm)) {
    const body = block(src, m.index + m[0].length);
    const map = /@@map\(\s*"([^"]+)"\s*\)/.exec(body);
    for (const line of body.split('\n')) {
      const f = /^\s*(\w+)\s+(\w+\??(?:\[\])?)/.exec(line);
      if (f && PRISMA_SCALAR.test(f[2])) out.push({ entity: m[1], table: map?.[1] ?? m[1], column: f[1], type: f[2] });
    }
  }
  return out;
}

// ── TypeORM (TypeScript decorators) ────────────────────────────────────────────
export function readTypeOrm(src) {
  if (!/@Entity\s*\(/.test(src)) return [];
  const out = [];
  for (const m of src.matchAll(/@Entity\s*\(\s*(?:['"`]([^'"`]+)['"`]|\{[^}]*name\s*:\s*['"`]([^'"`]+)['"`][^}]*\})?\s*\)[\s\S]*?class\s+(\w+)[^{]*\{/g)) {
    const body = block(src, m.index + m[0].length);
    for (const c of body.matchAll(/@(?:Column|PrimaryColumn|PrimaryGeneratedColumn|CreateDateColumn|UpdateDateColumn)\s*\([^)]*\)\s*(?:\n\s*@\w+\([^)]*\)\s*)*\s*(?:public\s+|readonly\s+)?(\w+)[!?]?\s*:\s*([\w<>[\] |]+)/g)) {
      out.push({ entity: m[3], table: m[1] ?? m[2] ?? snake(m[3]), column: c[1], type: c[2].trim() });
    }
  }
  return out;
}

// ── JPA / Hibernate (Java, Kotlin đơn giản) ───────────────────────────────────
export function readJpa(src) {
  if (!/@Entity\b/.test(src)) return [];
  const out = [];
  const cls = /@Entity\b[\s\S]*?class\s+(\w+)[^{]*\{/.exec(src);
  if (!cls) return out;
  const table = /@Table\s*\(\s*name\s*=\s*"([^"]+)"/.exec(src)?.[1] ?? cls[1];
  const body = block(src, cls.index + cls[0].length);
  for (const f of body.matchAll(/(?:@Column\s*\(([^)]*)\)\s*)?(?:@\w+(?:\([^)]*\))?\s*)*(?:private|protected|public)\s+(?:final\s+)?([\w<>.]+)\s+(\w+)\s*(?:=[^;]*)?;/g)) {
    if (/^(List|Set|Collection|Map)</.test(f[2]) || /^[A-Z]\w*$/.test(f[2]) && !/^(String|Integer|Long|Short|Double|Float|Boolean|BigDecimal|LocalDate|LocalDateTime|Instant|Date|UUID|byte\[\])$/.test(f[2])) continue;
    const named = f[1] && /name\s*=\s*"([^"]+)"/.exec(f[1]);
    out.push({ entity: cls[1], table, column: named?.[1] ?? f[3], type: f[2] });
  }
  return out;
}

// ── Django ─────────────────────────────────────────────────────────────────────
export function readDjango(src) {
  const out = [];
  for (const m of src.matchAll(/^class\s+(\w+)\s*\([^)]*models\.Model[^)]*\)\s*:/gm)) {
    const body = pyBody(src, m.index);
    const table = /db_table\s*=\s*['"]([^'"]+)['"]/.exec(body)?.[1] ?? snake(m[1]);
    for (const f of body.matchAll(/^\s{2,}(\w+)\s*=\s*models\.(\w+Field)\b/gm)) {
      if (/^(ForeignKey|OneToOneField|ManyToManyField)$/.test(f[2])) continue;
      out.push({ entity: m[1], table, column: f[1], type: f[2] });
    }
  }
  return out;
}

// ── SQLAlchemy (Column cũ + Mapped mới) ────────────────────────────────────────
export function readSqlAlchemy(src) {
  if (!/(Column\(|mapped_column\(|Mapped\[)/.test(src)) return [];
  const out = [];
  for (const m of src.matchAll(/^class\s+(\w+)\s*\(([^)]*)\)\s*:/gm)) {
    const body = pyBody(src, m.index);
    const table = /__tablename__\s*=\s*['"]([^'"]+)['"]/.exec(body)?.[1];
    if (!table) continue;
    for (const f of body.matchAll(/^\s{2,}(\w+)\s*(?::\s*Mapped\[([^\]]+)\])?\s*=\s*(?:Column|mapped_column)\(\s*(\w+)?/gm)) {
      if (/relationship/.test(f[0])) continue;
      out.push({ entity: m[1], table, column: f[1], type: f[2] ?? f[3] ?? '' });
    }
  }
  return out;
}

const READERS = [
  { ext: '.prisma', read: readPrisma },
  { ext: '.ts', read: readTypeOrm },
  { ext: '.java', read: readJpa },
  { ext: '.kt', read: readJpa },
  { ext: '.py', read: (s) => [...readDjango(s), ...readSqlAlchemy(s)] },
];

/**
 * Đọc mọi mô hình ORM được hỗ trợ dưới `root`.
 * @param {(name:string, ctx:{entity:string})=>object|null} classify
 * @param {(file:string)=>string} moduleOf
 */
export function inventoryOrm(root, classify, moduleOf) {
  const rows = [];
  const exts = new Set(READERS.map((r) => r.ext));
  for (const file of walk(root, exts)) {
    const reader = READERS.filter((r) => file.toLowerCase().endsWith(r.ext));
    if (!reader.length) continue;
    const src = readSafe(file);
    if (src === null) continue;
    for (const r of reader) {
      for (const c of r.read(src)) {
        const k = classify(c.column, { entity: c.entity });
        if (k) rows.push({ module: moduleOf(file), table: c.table, entity: c.entity, column: c.column, type: c.type, description: '', file, ...k });
      }
    }
  }
  return rows;
}
