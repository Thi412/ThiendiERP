/**
 * In-app Help content (Vietnamese) — one entry per module, matching
 * exactly what's actually built (per NAV_ITEMS), not aspirational.
 * Kept as plain data so updating wording never touches the page/layout
 * component itself.
 */

export interface HelpSection {
  id: string;
  title: string;
  when: string;
  how: string[];
  who: string;
  note?: string;
}

export const HELP_SECTIONS: HelpSection[] = [
  {
    id: "dashboard",
    title: "Dashboard — Trang tổng quan",
    when: "Mở app là thấy ngay, không cần bấm gì.",
    how: ["Xem số liệu tổng quan hôm nay: Lead mới, Opportunity đang mở, việc cần làm sắp tới hạn."],
    who: "Tất cả mọi người, mỗi ngày.",
  },
  {
    id: "leads",
    title: "Leads — Khách hàng tiềm năng",
    when: "Có khách mới liên hệ (gọi điện, nhắn tin, walk-in).",
    how: [
      'Bấm "New Lead"',
      "Điền tên, SĐT/email, nguồn khách (Facebook, TikTok, giới thiệu...)",
      "Lưu — Lead xuất hiện với trạng thái new",
      'Khi khách xác nhận có nhu cầu thật → bấm "Qualify" → hệ thống tự tạo Opportunity',
    ],
    who: "Bạn Sales — người tiếp xúc khách đầu tiên.",
  },
  {
    id: "opportunities",
    title: "Opportunities — Cơ hội bán hàng",
    when: "Sau khi 1 Lead được Qualify.",
    how: [
      "Đi qua các giai đoạn: open → proposal → negotiation → won/lost",
      "Tạo Quotation (báo giá) → gửi khách → khách Accept",
      "Đánh dấu Won → hệ thống tự động tạo Hợp đồng (Contract)",
      "Xem dạng Kanban trực quan tại Opportunities → Pipeline",
    ],
    who: "Bạn Sales + người quản lý theo dõi tiến độ chốt đơn.",
  },
  {
    id: "contracts",
    title: "Contracts — Hợp đồng",
    when: "Tự động xuất hiện sau khi Opportunity Won — không cần tạo tay.",
    how: [
      "Luồng: draft → gửi duyệt nội bộ → approved → sent (gửi khách) → signed (khách ký)",
      "Sau khi ký: hệ thống tự động tạo Invoice, tạo Student/Immigration Case (nếu áp dụng), tự tạo Checklist giấy tờ cần nộp",
    ],
    who: "Quản lý duyệt hợp đồng; Sales gửi cho khách ký.",
  },
  {
    id: "education",
    title: "Education — Học viên / Du học",
    when: "Xem/theo dõi hồ sơ học viên sau khi đã ký hợp đồng.",
    how: [
      "Xem thông tin cơ bản, khoá học đang theo",
      "Documents Checklist — nơi upload giấy tờ thật (Passport, CMND, Hợp đồng học phí, HSK...)",
      "Xem Activities (việc cần làm), Timeline (lịch sử)",
    ],
    who: "Người phụ trách học viên, quản lý.",
    note: "Đây là nơi DUY NHẤT để upload giấy tờ cho 1 học viên cụ thể — không upload ở Documents Hub.",
  },
  {
    id: "immigration",
    title: "Immigration — Hồ sơ di trú",
    when: "Giống hệt Education nhưng dành cho khách làm hồ sơ visa/di trú.",
    how: ["Cùng cấu trúc: thông tin cơ bản, Documents Checklist, Activities, Timeline."],
    who: "Nếu công ty có mảng tư vấn di trú riêng.",
  },
  {
    id: "finance",
    title: "Finance — Tài chính",
    when: "Cần xem/ghi nhận thanh toán.",
    how: [
      "Vào đúng Invoice (tự động tạo khi hợp đồng ký)",
      'Bấm "Record Payment" — nhập số tiền khách vừa đóng',
      "Hệ thống tự tính: đóng đủ → paid, đóng 1 phần → partially_paid",
      "Trang tổng quan Finance: tổng doanh thu, tổng đã thu, tổng còn nợ",
    ],
    who: "Quản lý, hoặc người phụ trách thu tiền.",
  },
  {
    id: "partners",
    title: "Partners — Đối tác & Trường liên kết",
    when: "Có đại lý giới thiệu khách (CTV), hoặc liên kết với trường/trung tâm khác.",
    how: [
      "Tạo Partner (đại lý/CTV) hoặc University (trường liên kết)",
      "Tạo Agreement (thoả thuận hợp tác) — ghi rõ % hoa hồng, thời hạn",
    ],
    who: "Quản lý, khi có hợp tác bên ngoài.",
  },
  {
    id: "marketing",
    title: "Marketing — Tiếp thị",
    when: "Chạy quảng cáo, cần biết khách đến từ đâu.",
    how: [
      'Tạo Campaign (VD: "Quảng cáo Facebook Tháng 8")',
      "Khi tạo Lead mới, ghi nhận Lead đó thuộc Campaign nào (UTM source/medium)",
      "Vào Campaign → xem Lead Attribution — biết chính xác campaign nào ra bao nhiêu khách",
    ],
    who: "Bạn Marketing.",
  },
  {
    id: "hr",
    title: "HR — Nhân sự",
    when: "Quản lý nghỉ phép, đánh giá nhân viên.",
    how: [
      'Nhân viên tự "Request Leave" (xin nghỉ phép) → quản lý Approve/Reject',
      "Quản lý tạo Performance Review (đánh giá) theo từng quý",
    ],
    who: "Quản lý + toàn bộ nhân viên (phần xin nghỉ phép).",
    note: "Thông tin nhân viên (tên, email, vai trò) quản lý ở Settings → Users, không phải ở đây.",
  },
  {
    id: "reports",
    title: "Reports — Báo cáo",
    when: "Xem định kỳ (tuần/tháng), không cần thao tác gì.",
    how: [
      "KPI tổng quan, Funnel (Lead → Qualified → Opportunity → Won)",
      "Doanh thu, hiệu suất từng Sales",
    ],
    who: "Quản lý.",
  },
  {
    id: "documents",
    title: "Documents Hub — Trung tâm tài liệu",
    when: "Cần tìm/kiểm duyệt tài liệu đã upload.",
    how: [
      'Tab Browse (mặc định): gõ tìm kiếm (VD: "passport canada expired"), hoặc lọc theo Sidebar bên trái',
      'Saved Views: bấm nhanh "Missing Documents", "Expiring Soon"...',
      "Bấm vào 1 file → xem Preview, sửa Metadata, xem Timeline, Restore version cũ",
      "Tick nhiều dòng → Verify/Archive/Download/Export/Delete hàng loạt",
      "Tab Dashboard: xem tổng quan số liệu tài liệu",
    ],
    who: "Người kiểm duyệt giấy tờ (Verify), quản lý theo dõi hồ sơ sắp hết hạn.",
    note: "KHÔNG PHẢI nơi upload file mới — chỉ để tìm kiếm/quản lý tài liệu đã upload từ Education/Immigration.",
  },
  {
    id: "automation",
    title: "Automation — Tự động hoá",
    when: 'Muốn hệ thống tự làm gì đó khi có sự kiện xảy ra (VD: có Lead mới → tự tạo nhắc việc gọi điện).',
    how: [
      "Vào Automation → New Rule",
      "Chọn sự kiện kích hoạt (Lead mới, Opportunity đổi giai đoạn...)",
      "Chọn hành động: Tạo Task, Tạo Reminder, hoặc Gửi Email",
    ],
    who: "Quản lý, thiết lập 1 lần rồi để hệ thống tự chạy.",
    note: '"Gửi Email" hiện CHƯA gửi thật (chưa kết nối nhà cung cấp email) — chỉ Task/Reminder trong app là hoạt động thật.',
  },
  {
    id: "settings",
    title: "Settings — Cài đặt (chỉ Quản lý/Admin)",
    when: "Gán quyền nhân viên mới, chỉnh cấu hình hệ thống.",
    how: [
      "Users: gán Role + Branch cho nhân viên mới — bắt buộc làm ngay sau khi ai đó đăng ký tài khoản",
      "Roles & Permissions: chỉnh quyền chi tiết cho từng vai trò",
      'Checklist Templates: tạo bộ giấy tờ mẫu cho từng loại dịch vụ (VD: Template riêng "Tiếng Trung" khác "Du học")',
      "Branches: quản lý chi nhánh (nếu có nhiều địa điểm)",
    ],
    who: "Chỉ CEO/Super Admin.",
  },
];

export const ROLE_SUMMARY = [
  {
    role: "Quản lý (CEO)",
    main: "Dashboard, Reports, Settings, duyệt Contract/Payment",
    occasional: "Tất cả mục còn lại",
  },
  {
    role: "Bạn Sales",
    main: "Leads, Opportunities, Pipeline, Education (upload giấy tờ)",
    occasional: "Documents Hub (tìm hồ sơ)",
  },
  {
    role: "Bạn Marketing",
    main: "Marketing (Campaign), theo dõi Lead Attribution",
    occasional: "Reports (xem hiệu quả quảng cáo)",
  },
];
