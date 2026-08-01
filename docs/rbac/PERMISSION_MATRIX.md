# RBAC Permission Matrix — Thiên Di ERP

*Sinh trực tiếp từ dữ liệu thật trong `core.role_permissions` (không phải tài liệu lý thuyết). Cập nhật lại file này nếu quyền của role nào thay đổi.*

## Cách đọc bảng

- **✅** = role có quyền `.view` tương ứng → **thấy** mục này trên Sidebar/Command Palette
- **—** = không có quyền → mục **tự động ẩn**, và nếu cố truy cập thẳng URL sẽ thấy trang "No access" (không phải danh sách trống gây hiểu lầm)
- Mọi ô ✅ đều được xác minh ở **2 tầng độc lập**: RLS (database) + gate tường minh ở trang (Next.js Server Component) — không chỉ ẩn giao diện.

## Ma trận đầy đủ

| Role | Leads | Opportunities | Education | Immigration | Finance | Partners | Marketing | Documents | Automation | Settings |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **super_admin** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **ceo** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **branch_manager** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **sales_manager** | ✅ | ✅ | — | — | — | ✅ | ✅ | ✅ | — | — |
| **sales_consultant** | ✅ | ✅ | — | — | — | — | ✅ | ✅ | — | — |
| **marketing_manager** | — | — | — | — | — | — | ✅ | — | — | — |
| **marketing_executive** | — | — | — | — | — | — | ✅ | — | — | — |
| **finance** | — | — | — | — | ✅ | — | — | — | — | — |
| **hr** | — | — | — | — | — | — | — | ✅ | — | ✅ |
| **academic_manager** | — | — | ✅ | — | — | ✅ | — | ✅ | — | — |
| **teacher** | — | — | ✅ | — | — | — | — | ✅ | — | — |
| **visa_manager** | — | — | — | ✅ | — | — | — | ✅ | — | — |
| **visa_officer** | — | — | — | ✅ | — | — | — | ✅ | — | — |
| **partner_school** | — | — | — | — | — | — | — | — | — | — |
| **agency_partner** | — | — | — | — | — | — | — | — | — | — |
| **student** | — | — | — | — | — | — | — | — | — | — |
| **applicant** | — | — | — | — | — | — | — | — | — | — |

*(Dashboard, HR-Leave, AI Center, Reports, Hướng dẫn: hiện cho **mọi** role đã đăng nhập + được gán role/branch — không có quyền `.view` riêng, vì dữ liệu bên trong đã tự giới hạn đúng phạm vi qua RLS. Xem mục "Vì sao 5 mục này không cần gate riêng" bên dưới.)*

## Permission code dùng để gate từng mục

| Mục Sidebar | Permission code |
|---|---|
| Leads | `crm.lead.view` |
| Opportunities | `crm.opportunity.view` |
| Pipeline | `crm.opportunity.view` (cùng dữ liệu, view khác) |
| Education | `education.student.view` |
| Immigration | `immigration.case.view` |
| Finance | `finance.invoice.view` |
| Partners | `partners.partner.view` |
| Marketing | `marketing.campaign.view` |
| Documents | `documents.checklist.view` |
| Automation | `automation.rule.view` |
| Settings | `core.users.manage` |

## Vì sao 5 mục không cần gate riêng

- **Dashboard** — tổng hợp số liệu, mỗi widget bên trong tự query qua RLS đã giới hạn đúng phạm vi của người xem (không hiện dữ liệu người khác).
- **HR** — mọi nhân viên đều có lý do chính đáng để vào (tự tạo đơn xin nghỉ phép của chính mình — RLS cho phép `user_id = chính mình` mà không cần permission `.view` riêng). Chỉ phần **Departments** bên trong bị ẩn nếu thiếu `hr.department.view`.
- **AI Center** — hiện là "Coming Soon" (Phase 7), chưa có dữ liệu thật để cần bảo vệ.
- **Reports** — thuần đọc, không có bảng riêng — mỗi số liệu tự lấy qua RLS của module gốc (VD: Sales Consultant vào Reports vẫn chỉ thấy đúng Lead/Opportunity của chính mình).
- **Hướng dẫn** — tài liệu tĩnh, không phải dữ liệu nghiệp vụ.

## 3 lớp bảo vệ đã xác minh cho mỗi module có gate

```
Lớp 1 — Sidebar/Command Palette (UI)
    -> lọc theo requiredPermission trong nav-items.ts, tính server-side ở layout.tsx

Lớp 2 — Trang (Next.js Server Component)
    -> mỗi page.tsx tự gọi hasPermission("xxx.view") TRƯỚC KHI query dữ liệu
    -> thiếu quyền -> hiện "No access" rõ ràng, KHÔNG load dữ liệu

Lớp 3 — RLS (PostgreSQL, không thể bỏ qua dù có bug ở Lớp 1/2)
    -> mọi SELECT policy chính đều có core.current_role_has_permission('xxx.view')
    -> đây là lớp bảo vệ THẬT SỰ -- Lớp 1/2 chỉ là UX, không phải điểm chặn duy nhất
```

**Xác nhận quan trọng**: trước bản sửa này, **Lớp 3 luôn hoạt động đúng** — không có module nào từng rò rỉ dữ liệu thật ra ngoài phạm vi quyền. Vấn đề chỉ nằm ở Lớp 1 (Sidebar hiện tất cả) và Lớp 2 (8/10 trang thiếu gate tường minh, khiến trang hiện "trống" gây hiểu lầm thay vì "Không có quyền", và 3 trang còn để lộ form "Tạo mới" dù thiếu quyền tạo).

## Phát hiện cần anh/chị xác nhận riêng (không tự sửa)

`student`, `applicant`, `partner_school`, `agency_partner` (các role bên ngoài công ty — khách hàng/đối tác) hiện vẫn có quyền `hr.leave.request` (xin nghỉ phép) — về logic nghiệp vụ, đây là các role không phải nhân viên, không nên có quyền này. Đây là quyết định sản phẩm, chưa tự sửa trong lần audit này.
