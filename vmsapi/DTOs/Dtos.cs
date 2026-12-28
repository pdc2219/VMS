using System.ComponentModel.DataAnnotations;

namespace VMS.API.DTOs
{
    // ── CHECK-IN ─────────────────────────────────────────────────────────────
    public class CheckInRequest
    {
        [Required] public string Name { get; set; } = string.Empty;
        [Required] public string Mobile { get; set; } = string.Empty;
        public string? Email { get; set; }
        public string? Purpose { get; set; }
        [Required(ErrorMessage = "Host / Employee is required to generate visitor pass")]
        [Range(1, int.MaxValue, ErrorMessage = "Please select a valid Host / Employee")]
        public int? EmployeeId { get; set; }
        public string? Company { get; set; }
        public int TotalCount { get; set; } = 1;
        public string? PhotoBase64 { get; set; }
        public string? IdType { get; set; }
        public string? IdNumber { get; set; }
        public string? IdPhotoBase64 { get; set; }
        public string? VehicleNo { get; set; }
        public bool HasLaptop { get; set; } = false;
        public bool HasMobile { get; set; } = false;
        public bool HasPackingBox { get; set; } = false;
        public bool HasBag { get; set; } = false;
        public string? AdditionalNames { get; set; }
        public string? VisitorCategory { get; set; }
        public int? BranchId { get; set; }
        public int? ExpectedDurationMinutes { get; set; }
        public int? AppointmentId { get; set; }
    }

    // ── VISITOR RESPONSE ──────────────────────────────────────────────────────
    public class VisitorDto
    {
        public int Id { get; set; }
        public string BadgeId { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public string Mobile { get; set; } = string.Empty;
        public string? Purpose { get; set; }
        public int? EmployeeId { get; set; }
        public string? EmployeeName { get; set; }
        public string? Company { get; set; }
        public int TotalCount { get; set; }
        public string? PhotoBase64 { get; set; }
        public string? AdditionalNames { get; set; }
        public string? IdType { get; set; }
        public string? IdNumber { get; set; }
        public string? IdPhotoBase64 { get; set; }
        public string? VehicleNo { get; set; }
        public bool HasLaptop { get; set; }
        public bool HasMobile { get; set; }
        public bool HasPackingBox { get; set; }
        public bool HasBag { get; set; }
        public string Status { get; set; } = string.Empty;
        public string VisitorCategory { get; set; } = "External";
        public int? BranchId { get; set; }
        public string? BranchName { get; set; }
        public string? BranchCode { get; set; }
        public string? BadgeCode { get; set; }
        public DateTime CheckIn { get; set; }
        public DateTime? CheckOut { get; set; }
        public int? DurationMinutes { get; set; }
        public string? DurationText { get; set; }
        public int ExpectedDurationMinutes { get; set; }
        public DateTime? ExpectedCheckOut { get; set; }
        public bool ExpiryAlertSent { get; set; }
        public DateTime CreatedAt { get; set; }
    }

    // ── EMPLOYEE ──────────────────────────────────────────────────────────────
    public class EmployeeDto
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? Department { get; set; }
        public string? Email { get; set; }
        public string? Mobile { get; set; }
        public int? BranchId { get; set; }
        public string? BranchName { get; set; }
        public string? BranchCode { get; set; }
        public bool IsActive { get; set; }
        public bool CanViewAllReports { get; set; }
        public DateTime CreatedAt { get; set; }
    }

    public class CreateEmployeeRequest
    {
        [Required] public string Name { get; set; } = string.Empty;
        public string? Department { get; set; }
        public string? Email { get; set; }
        public string? Mobile { get; set; }
        public int? BranchId { get; set; }
        public bool? IsActive { get; set; }
        public bool? CanViewAllReports { get; set; }
    }

    public class BulkImportEmployeeRowDto
    {
        public string Name { get; set; } = string.Empty;
        public string? Branch { get; set; }
        public string? Department { get; set; }
        public string? Email { get; set; }
        public string? Mobile { get; set; }
        public bool CanViewAllReports { get; set; } = false;
    }

    public class BulkImportEmployeesRequest
    {
        public List<BulkImportEmployeeRowDto> Rows { get; set; } = new();
    }

    // ── APPOINTMENT ───────────────────────────────────────────────────────────
    public class AppointmentDto
    {
        public int Id { get; set; }
        public string VisitorName { get; set; } = string.Empty;
        public string? VisitorMobile { get; set; }
        public string? VisitorEmail { get; set; }
        public string? VisitorCompany { get; set; }
        public int? EmployeeId { get; set; }
        public string? EmployeeName { get; set; }
        public string? Purpose { get; set; }
        public DateTime ScheduledAt { get; set; }
        public string Status { get; set; } = string.Empty;
        public string VisitorCategory { get; set; } = "External";
        public int? BranchId { get; set; }
        public string? BranchName { get; set; }
        public string? BranchCode { get; set; }
        public string? Notes { get; set; }
        public string? PhotoBase64 { get; set; }
        public int ExpectedDurationMinutes { get; set; } = 60;
        public DateTime? TripFromDate { get; set; }
        public DateTime? TripToDate { get; set; }
        public string? TripTiming { get; set; }
        public DateTime CreatedAt { get; set; }
    }

    public class UpdatePhotoRequest
    {
        [Required]
        public string PhotoBase64 { get; set; } = string.Empty;
    }

    public class CreateAppointmentRequest
    {
        [Required] public string VisitorName { get; set; } = string.Empty;
        public string? VisitorMobile { get; set; }
        public string? VisitorCompany { get; set; }
        public int? EmployeeId { get; set; }
        public string? Purpose { get; set; }
        [Required] public DateTime ScheduledAt { get; set; }
        public string? Notes { get; set; }
        public string? VisitorEmail { get; set; }
        public string? PhotoBase64 { get; set; }
        public string? InviteToken { get; set; }
        public string? VisitorCategory { get; set; }
        public int? BranchId { get; set; }
        public int? ExpectedDurationMinutes { get; set; }
        public DateTime? TripFromDate { get; set; }
        public DateTime? TripToDate { get; set; }
        public string? TripTiming { get; set; }
        public bool AutoApprove { get; set; } = false;
    }

    public class UpdateAppointmentStatusRequest
    {
        public string? Status { get; set; }
    }

    // ── AUTH ──────────────────────────────────────────────────────────────────
    public class LoginRequest
    {
        [Required] public string Username { get; set; } = string.Empty;
        [Required] public string Password { get; set; } = string.Empty;
        public string? Portal { get; set; }
    }

    public class LoginResponse
    {
        public string Token { get; set; } = string.Empty;
        public string Username { get; set; } = string.Empty;
        public string Role { get; set; } = "admin";
        public int? BranchId { get; set; }
        public string? BranchName { get; set; }
        public string? BranchCode { get; set; }
        public DateTime ExpiresAt { get; set; }
    }

    // ── DASHBOARD ─────────────────────────────────────────────────────────────
    public class DashboardDto
    {
        public int TotalToday { get; set; }
        public int CurrentlyInside { get; set; }
        public int CheckedOutToday { get; set; }
        public int PendingAppointments { get; set; }
        public int TotalThisMonth { get; set; }
        public int TotalAllTime { get; set; }
        public double AvgDurationMinutes { get; set; }
        public List<DailyCountDto> Last7Days { get; set; } = new();
        public List<VisitorDto> RecentVisitors { get; set; } = new();
    }

    public class DailyCountDto
    {
        public string Date { get; set; } = string.Empty;
        public int Count { get; set; }
    }

    // ── OTP ───────────────────────────────────────────────────────────────────
    public class OtpRequest
    {
        [Required] public string Mobile { get; set; } = string.Empty;
        public string? Email { get; set; }
        public bool ForVisitor { get; set; } = false;
    }

    public class OtpVerifyRequest
    {
        [Required] public string Mobile { get; set; } = string.Empty;
        [Required] public string Otp { get; set; } = string.Empty;
    }

    // ── VISITOR SHARE INVITE LINK ─────────────────────────────────────────────
    public class CreateInviteLinkRequest
    {
        [Required] public int EmployeeId { get; set; }
        [Required, MaxLength(150)] public string VisitorName { get; set; } = string.Empty;
        [Required, EmailAddress, MaxLength(200)] public string VisitorEmail { get; set; } = string.Empty;
        public string? VisitorMobile { get; set; }
        public string? VisitorCategory { get; set; } // "Internal" | "External"
        public int? BranchId { get; set; }
    }

    public class VisitorInviteDto
    {
        public int Id { get; set; }
        public string Token { get; set; } = string.Empty;
        public string EncryptedCode { get; set; } = string.Empty;
        public int? EmployeeId { get; set; }
        public string? EmployeeName { get; set; }
        public string? EmployeeDepartment { get; set; }
        public string VisitorName { get; set; } = string.Empty;
        public string VisitorEmail { get; set; } = string.Empty;
        public string? VisitorMobile { get; set; }
        public string VisitorCategory { get; set; } = "External";
        public int? BranchId { get; set; }
        public string? BranchName { get; set; }
        public bool IsKioskScan { get; set; }
        public DateTime ExpiresAt { get; set; }
        public DateTime CreatedAt { get; set; }
        public bool IsUsed { get; set; }
        public bool IsExpired { get; set; }
        public bool Valid { get; set; }
        public string? Reason { get; set; }
        public int RemainingSeconds { get; set; }
        public string ShareUrl { get; set; } = string.Empty;
        public bool EmailSent { get; set; }
    }

    // ── SETTINGS ──────────────────────────────────────────────────────────────
    public class SettingDto
    {
        public string Key { get; set; } = string.Empty;
        public string? Value { get; set; }
    }

    public class TestEmailRequest
    {
        [Required, EmailAddress]
        public string To { get; set; } = string.Empty;
    }

    public class MailRelaySettingsDto
    {
        public bool Enabled { get; set; } = true;
        public string Host { get; set; } = "smtp.gmail.com";
        public int Port { get; set; } = 587;
        public bool EnableSsl { get; set; } = true;
        public string SenderEmail { get; set; } = string.Empty;
        public string SenderName { get; set; } = "Visitor Management System";
        public string Username { get; set; } = string.Empty;
        public string? Password { get; set; }
    }

    public class LinkExpirySettingsDto
    {
        public int InviteExpiryMinutes { get; set; } = 3;
        public int KioskScanExpiryMinutes { get; set; } = 2;
        public int OtpExpiryMinutes { get; set; } = 3;
    }

    public class ExtendMeetingRequest
    {
        public int ExtendMinutes { get; set; } = 30;
    }

    public class WhatsAppSettingsDto
    {
        public bool Enabled { get; set; } = false;
        public string GraphApiVersion { get; set; } = "v22.0";
        public string PhoneNumberId { get; set; } = "1491407000730420";
        public string WabaId { get; set; } = "1770584161333750";
        public string? AccessToken { get; set; }
        public string VerifyToken { get; set; } = "poorvi_vms_verify_2026";
        public string? AppSecret { get; set; }
        public bool RequireSignature { get; set; } = false;
        public string LanguageCode { get; set; } = "en";
        public string HostApprovalTemplate { get; set; } = "vms_visitor_approval";
        public string VisitorPassTemplate { get; set; } = "vms_visitorpass";
        public string? InviteTemplate { get; set; }
        public string DefaultCountryCode { get; set; } = "91";
        public string? CallbackUrl { get; set; }
        public bool HasAccessToken { get; set; }
        public bool HasAppSecret { get; set; }
    }

    public class TestWhatsAppRequest
    {
        [Required]
        public string To { get; set; } = string.Empty;
        public string? TemplateName { get; set; }
        public string? Message { get; set; }
        public int? AppointmentId { get; set; }
    }
}
