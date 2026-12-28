using System.ComponentModel.DataAnnotations;

namespace VMS.API.Models
{
    public class Setting
    {
        [Key, MaxLength(100)]
        public string Key { get; set; } = string.Empty;  // "company_name", "logo", etc.

        public string? Value { get; set; }

        public DateTime UpdatedAt { get; set; } = DateTime.Now;
    }
}
