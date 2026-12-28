using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace VMS.API.Models
{
    public class Visitor
    {
        [Key]
        public int Id { get; set; }

        [Required, MaxLength(30)]
        public string BadgeId { get; set; } = string.Empty;  // VMS-20260804-001

        [Required, MaxLength(150)]
        public string Name { get; set; } = string.Empty;

        [Required, MaxLength(15)]
        public string Mobile { get; set; } = string.Empty;

        [MaxLength(100)]
        public string? Purpose { get; set; }  // Meeting/Delivery/Interview/Other

        public int? EmployeeId { get; set; }

        [ForeignKey("EmployeeId")]
        public Employee? Employee { get; set; }

        [MaxLength(250)]
        public string? Company { get; set; }

        public int TotalCount { get; set; } = 1;

        [MaxLength(1000)]
        public string? AdditionalNames { get; set; }

        public string? PhotoBase64 { get; set; }  // Webcam photo as base64

        [MaxLength(50)]
        public string? IdType { get; set; }  // Aadhaar/PAN/Passport/DL

        [MaxLength(100)]
        public string? IdNumber { get; set; }

        public string? IdPhotoBase64 { get; set; }

        [MaxLength(20)]
        public string? VehicleNo { get; set; }

        public bool HasLaptop { get; set; } = false;
        public bool HasMobile { get; set; } = false;
        public bool HasPackingBox { get; set; } = false;
        public bool HasBag { get; set; } = false;

        [MaxLength(20)]
        public string Status { get; set; } = "in";  // "in" | "out"

        [MaxLength(30)]
        public string VisitorCategory { get; set; } = "External"; // "Internal" | "External"

        public int? BranchId { get; set; }
        public string? BranchName { get; set; }
        public string? BranchCode { get; set; }

        public DateTime CheckIn { get; set; } = DateTime.Now;

        public DateTime? CheckOut { get; set; }

        public int? DurationMinutes { get; set; }

        public int ExpectedDurationMinutes { get; set; } = 60;

        public DateTime? ExpectedCheckOut { get; set; }

        public bool ExpiryAlertSent { get; set; } = false;

        public DateTime CreatedAt { get; set; } = DateTime.Now;
    }
}
