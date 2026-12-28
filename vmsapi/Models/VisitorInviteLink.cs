using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace VMS.API.Models
{
    public class VisitorInviteLink
    {
        [Key]
        public int Id { get; set; }

        [Required, MaxLength(64)]
        public string Token { get; set; } = string.Empty;

        public int? EmployeeId { get; set; }

        [ForeignKey("EmployeeId")]
        public Employee? Employee { get; set; }

        [MaxLength(150)]
        public string VisitorName { get; set; } = string.Empty;

        [MaxLength(200)]
        public string VisitorEmail { get; set; } = string.Empty;

        [MaxLength(15)]
        public string? VisitorMobile { get; set; }

        [MaxLength(30)]
        public string VisitorCategory { get; set; } = "External"; // "Internal" | "External"

        public int? BranchId { get; set; }
        public string? BranchName { get; set; }

        public bool IsKioskScan { get; set; } = false;

        public DateTime ExpiresAt { get; set; }

        public bool IsUsed { get; set; } = false;

        public DateTime? UsedAt { get; set; }

        public int? AppointmentId { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
