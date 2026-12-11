// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Danh mục dịch vụ bên ngoài — NGUỒN DUY NHẤT cho lệnh `flows`.
//
// xuyenBienGioi:
//   'co'        máy chủ xử lý ở nước ngoài (Luật 91 Điều 20 khoản 1 điểm b, c)
//   'tuy-vung'  tuỳ vùng (region) triển khai — phải xác nhận cấu hình thực tế
//   'khong'     nhà cung cấp đặt tại Việt Nam (vẫn cần xác nhận nơi lưu dữ liệu)
//   'thap'      chỉ trao đổi xác thực / siêu dữ liệu, thường không mang dữ liệu cá nhân của người dùng cuối
// nhom: llm | nhan-tin | luu-tru | xac-thuc | email | giam-sat | du-lieu
// quocGia: nơi đặt trụ sở / xử lý mặc định theo công bố của nhà cung cấp. Kiểm lại khi lập hồ sơ.

export const PROVIDERS = [
  // ── Mô hình ngôn ngữ (AI) ──
  { id: 'anthropic', ten: 'Anthropic (Claude API)', nhom: 'llm', quocGia: 'Hoa Kỳ', xuyenBienGioi: 'co', host: /api\.anthropic\.com/ },
  { id: 'openai', ten: 'OpenAI API', nhom: 'llm', quocGia: 'Hoa Kỳ', xuyenBienGioi: 'co', host: /api\.openai\.com/ },
  { id: 'azure-openai', ten: 'Azure OpenAI', nhom: 'llm', quocGia: 'theo vùng Azure', xuyenBienGioi: 'tuy-vung', host: /[\w-]+\.openai\.azure\.com|cognitiveservices\.azure\.com/ },
  { id: 'gemini', ten: 'Google Gemini API', nhom: 'llm', quocGia: 'Hoa Kỳ', xuyenBienGioi: 'co', host: /generativelanguage\.googleapis\.com/ },
  { id: 'vertex', ten: 'Google Vertex AI', nhom: 'llm', quocGia: 'theo vùng GCP', xuyenBienGioi: 'tuy-vung', host: /aiplatform\.googleapis\.com/ },
  { id: 'bedrock', ten: 'AWS Bedrock', nhom: 'llm', quocGia: 'theo vùng AWS', xuyenBienGioi: 'tuy-vung', host: /bedrock(-runtime)?\.[\w-]+\.amazonaws\.com/ },
  { id: 'deepseek', ten: 'DeepSeek API', nhom: 'llm', quocGia: 'Trung Quốc', xuyenBienGioi: 'co', host: /api\.deepseek\.com/ },
  { id: 'mistral', ten: 'Mistral API', nhom: 'llm', quocGia: 'Pháp (EU)', xuyenBienGioi: 'co', host: /api\.mistral\.ai/ },
  { id: 'openrouter', ten: 'OpenRouter', nhom: 'llm', quocGia: 'Hoa Kỳ (chuyển tiếp tới nhiều nhà cung cấp)', xuyenBienGioi: 'co', host: /openrouter\.ai/ },
  { id: 'groq', ten: 'Groq', nhom: 'llm', quocGia: 'Hoa Kỳ', xuyenBienGioi: 'co', host: /api\.groq\.com/ },
  { id: 'cohere', ten: 'Cohere', nhom: 'llm', quocGia: 'Canada / Hoa Kỳ', xuyenBienGioi: 'co', host: /api\.cohere\.(ai|com)/ },
  // ── Nhắn tin, kênh ──
  { id: 'zalo', ten: 'Zalo (VNG)', nhom: 'nhan-tin', quocGia: 'Việt Nam', xuyenBienGioi: 'khong', host: /openapi\.zalo\.me|oauth\.zaloapp\.com|bot-api\.zaloplatforms\.com|business\.openapi\.zalo\.me/ },
  { id: 'meta', ten: 'Meta (WhatsApp / Messenger Graph API)', nhom: 'nhan-tin', quocGia: 'Hoa Kỳ', xuyenBienGioi: 'co', host: /graph\.facebook\.com/ },
  { id: 'telegram', ten: 'Telegram Bot API', nhom: 'nhan-tin', quocGia: 'UAE / quốc tế', xuyenBienGioi: 'co', host: /api\.telegram\.org/ },
  { id: 'slack', ten: 'Slack', nhom: 'nhan-tin', quocGia: 'Hoa Kỳ', xuyenBienGioi: 'co', host: /hooks\.slack\.com|slack\.com\/api/ },
  { id: 'teams', ten: 'Microsoft Teams / Graph', nhom: 'nhan-tin', quocGia: 'theo vùng tenant M365', xuyenBienGioi: 'tuy-vung', host: /graph\.microsoft\.com|webhook\.office\.com/ },
  { id: 'onesignal', ten: 'OneSignal (push)', nhom: 'nhan-tin', quocGia: 'Hoa Kỳ', xuyenBienGioi: 'co', host: /onesignal\.com/ },
  { id: 'azure-devops', ten: 'Azure DevOps', nhom: 'du-lieu', quocGia: 'theo vùng organization', xuyenBienGioi: 'tuy-vung', host: /dev\.azure\.com|visualstudio\.com/ },
  { id: 'powerbi', ten: 'Power BI', nhom: 'du-lieu', quocGia: 'theo vùng tenant', xuyenBienGioi: 'tuy-vung', host: /app\.powerbi\.com|api\.powerbi\.com|analysis\.windows\.net/ },
  { id: 'logic-apps', ten: 'Azure Logic Apps (webhook)', nhom: 'du-lieu', quocGia: 'theo vùng Azure', xuyenBienGioi: 'tuy-vung', host: /[\w-]+\.logic\.azure\.com/ },
  { id: 'fcm', ten: 'Firebase Cloud Messaging', nhom: 'nhan-tin', quocGia: 'Hoa Kỳ', xuyenBienGioi: 'co', host: /fcm\.googleapis\.com|firebaseio\.com/ },
  // ── Email ──
  { id: 'sendgrid', ten: 'SendGrid', nhom: 'email', quocGia: 'Hoa Kỳ', xuyenBienGioi: 'co', host: /api\.sendgrid\.com|smtp\.sendgrid\.net/ },
  { id: 'mailgun', ten: 'Mailgun', nhom: 'email', quocGia: 'Hoa Kỳ / EU', xuyenBienGioi: 'co', host: /api\.(eu\.)?mailgun\.net/ },
  { id: 'gmail-smtp', ten: 'Gmail / Google Workspace SMTP', nhom: 'email', quocGia: 'Hoa Kỳ', xuyenBienGioi: 'co', host: /smtp\.gmail\.com/ },
  { id: 'o365-smtp', ten: 'Microsoft 365 SMTP', nhom: 'email', quocGia: 'theo vùng tenant M365', xuyenBienGioi: 'tuy-vung', host: /smtp\.office365\.com/ },
  // ── Công cụ, MCP bên ngoài (agent đọc / ghi dữ liệu qua đây) ──
  { id: 'github-copilot', ten: 'GitHub Copilot MCP', nhom: 'llm', quocGia: 'Hoa Kỳ', xuyenBienGioi: 'co', host: /api\.githubcopilot\.com/ },
  { id: 'atlassian', ten: 'Atlassian (Jira / Confluence MCP)', nhom: 'du-lieu', quocGia: 'theo vùng site Atlassian', xuyenBienGioi: 'co', host: /mcp\.atlassian\.com|[\w-]+\.atlassian\.net/ },
  { id: 'notion', ten: 'Notion MCP', nhom: 'du-lieu', quocGia: 'Hoa Kỳ', xuyenBienGioi: 'co', host: /mcp\.notion\.com|api\.notion\.com/ },
  { id: 'cloud-run', ten: 'Google Cloud Run (máy chủ ứng dụng)', nhom: 'luu-tru', quocGia: 'theo vùng GCP', xuyenBienGioi: 'tuy-vung', host: /[\w-]+\.a\.run\.app|[\w-]+\.run\.app/ },
  // ── Lưu trữ, dữ liệu ──
  { id: 'azure-blob', ten: 'Azure Blob Storage', nhom: 'luu-tru', quocGia: 'theo vùng storage account', xuyenBienGioi: 'tuy-vung', host: /[\w-]+\.blob\.core\.windows\.net/ },
  { id: 'azure-sql', ten: 'Azure SQL', nhom: 'luu-tru', quocGia: 'theo vùng Azure', xuyenBienGioi: 'tuy-vung', host: /[\w-]+\.database\.windows\.net/ },
  { id: 'gcs', ten: 'Google Cloud Storage', nhom: 'luu-tru', quocGia: 'theo vùng bucket', xuyenBienGioi: 'tuy-vung', host: /storage\.googleapis\.com/ },
  { id: 'bigquery', ten: 'Google BigQuery', nhom: 'du-lieu', quocGia: 'theo vùng dataset', xuyenBienGioi: 'tuy-vung', host: /bigquery\.googleapis\.com/ },
  { id: 'pubsub', ten: 'Google Pub/Sub', nhom: 'du-lieu', quocGia: 'theo vùng GCP', xuyenBienGioi: 'tuy-vung', host: /pubsub\.googleapis\.com/ },
  { id: 's3', ten: 'AWS S3', nhom: 'luu-tru', quocGia: 'theo vùng bucket', xuyenBienGioi: 'tuy-vung', host: /s3[.-][\w-]*\.?amazonaws\.com/ },
  // ── Giám sát, log (thường chứa dữ liệu cá nhân trong log) ──
  { id: 'sentry', ten: 'Sentry', nhom: 'giam-sat', quocGia: 'Hoa Kỳ / EU', xuyenBienGioi: 'co', host: /[\w.-]*sentry\.io/ },
  { id: 'app-insights', ten: 'Azure Application Insights', nhom: 'giam-sat', quocGia: 'theo vùng Azure', xuyenBienGioi: 'tuy-vung', host: /applicationinsights\.azure\.com|dc\.services\.visualstudio\.com/ },
  { id: 'datadog', ten: 'Datadog', nhom: 'giam-sat', quocGia: 'Hoa Kỳ / EU', xuyenBienGioi: 'co', host: /datadoghq\.(com|eu)/ },
  // ── Xác thực ──
  { id: 'google-auth', ten: 'Google OAuth / token', nhom: 'xac-thuc', quocGia: 'Hoa Kỳ', xuyenBienGioi: 'thap', host: /oauth2\.googleapis\.com|accounts\.google\.com|www\.googleapis\.com\/(oauth2|auth)/ },
  { id: 'entra', ten: 'Microsoft Entra ID', nhom: 'xac-thuc', quocGia: 'theo vùng tenant', xuyenBienGioi: 'thap', host: /login\.microsoftonline\.com|sts\.windows\.net/ },
  { id: 'cloudflare-dns', ten: 'Cloudflare DNS-over-HTTPS', nhom: 'xac-thuc', quocGia: 'quốc tế', xuyenBienGioi: 'thap', host: /cloudflare-dns\.com/ },
];

// Tên miền không phải dịch vụ xử lý dữ liệu (tài liệu, lược đồ, ví dụ) — không báo là "chưa phân loại".
/**
 * Pháp nhân nước ngoài đã đăng ký thuế tại Việt Nam (Thông tư 80/2021/TT-BTC, MST 9000xxxxxx) — điền cột
 * "Mã số thuế" của bảng bên xử lý / bên nhận. Pháp nhân phải KHỚP hóa đơn / hợp đồng thật: mua qua đại lý (CSP,
 * reseller) trong nước thì bên ký hợp đồng là đại lý, MST khác. Khai `benNhan.<id>.maSoThue` để ghi đè.
 * Kiểm ngày 11/12/2026. Nguồn: Cục Thuế DNL, Thông báo 357/TB-DNL ngày 19/11/2022 (chính thức, 39 nhà cung cấp);
 * danh sách tổng hợp tới 09/2025 (beyondvn.com, không chính thức) cho các mã cấp sau 2022.
 */
const TB357 = 'Thông báo 357/TB-DNL ngày 19/11/2022 của Cục Thuế doanh nghiệp lớn';
const DS2025 = 'danh sách nhà cung cấp nước ngoài đăng ký thuế tới 09/2025 (tổng hợp, chưa đối chiếu bản chính thức)';
const GOOGLE = { ten: 'Google Asia Pacific Pte Ltd', mst: '9000000415', nguon: TB357 };
const MICROSOFT = { ten: 'Microsoft Regional Sales Pte Ltd', mst: '9000000045', nguon: TB357 };
const AWS = { ten: 'Amazon Web Services Inc.', mst: '9000001578', nguon: DS2025 };
export const PHAP_NHAN_VN = {
  gemini: GOOGLE, vertex: GOOGLE, 'cloud-run': GOOGLE, gcs: GOOGLE, bigquery: GOOGLE, pubsub: GOOGLE, fcm: GOOGLE, 'gmail-smtp': GOOGLE,
  'azure-openai': MICROSOFT, teams: MICROSOFT, 'azure-devops': MICROSOFT, powerbi: MICROSOFT, 'logic-apps': MICROSOFT,
  'o365-smtp': MICROSOFT, 'azure-blob': MICROSOFT, 'azure-sql': MICROSOFT, 'app-insights': MICROSOFT,
  meta: { ten: 'Meta Platforms Ireland Limited', mst: '9000000327', nguon: TB357 },
  openai: { ten: 'OpenAI, L.L.C.', mst: '9000002042', nguon: DS2025 },
  bedrock: AWS, s3: AWS,
};

export const IGNORE_HOSTS = /(^|\.)(example\.(com|org|net|vn)|localhost|w3\.org|schemas\.(microsoft|xmlsoap|openxmlformats)\.(com|org)|json-schema\.org|github\.com|githubusercontent\.com|microsoft\.com|learn\.microsoft\.com|docs\.\w+|nuget\.org|npmjs\.(com|org)|angular\.io|mozilla\.org|tempuri\.org|acme\.com|test|invalid|purl\.org|openxmlformats\.org|apache\.org|swagger\.io|x\.vn|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|jsdelivr\.net|unpkg\.com|stackoverflow\.com|adaptivecards\.io|tailwindcss\.com|aka\.ms|schemastore\.org|wikipedia\.org|codeplex\.com|httpbin\.org|jquery\.com|developers\.cloudflare\.com|www\.google\.com)$/i;

// Hạ tầng nội bộ cụm (Kubernetes service, mạng nội bộ) — không phải bên thứ ba.
export const INTERNAL_HOSTS = /\.(svc\.cluster\.local|cluster\.local|local|internal|lan)$/i;
