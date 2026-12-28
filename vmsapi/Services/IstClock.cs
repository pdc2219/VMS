namespace VMS.API.Services
{
    /// <summary>
    /// Provides consistent India Standard Time (IST, UTC+05:30) wall-clock timestamps
    /// independent of the shared Windows hosting server's local OS timezone.
    /// </summary>
    public static class IstClock
    {
        private static readonly TimeZoneInfo IstTimeZone = ResolveIstTimeZone();

        private static TimeZoneInfo ResolveIstTimeZone()
        {
            foreach (var id in new[] { "India Standard Time", "Asia/Kolkata" })
            {
                try { return TimeZoneInfo.FindSystemTimeZoneById(id); } catch { }
            }
            return TimeZoneInfo.CreateCustomTimeZone("IST", TimeSpan.FromMinutes(330), "India Standard Time", "India Standard Time");
        }

        /// <summary>
        /// Current IST date and time (Kind = Unspecified).
        /// </summary>
        public static DateTime Now => TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, IstTimeZone);

        /// <summary>
        /// Current IST calendar date.
        /// </summary>
        public static DateTime Today => Now.Date;

        /// <summary>
        /// Ensures a DateTime stored as UTC (such as Appointment.ScheduledAt from frontend ISO strings)
        /// carries DateTimeKind.Utc so System.Text.Json serializes it with 'Z'.
        /// </summary>
        public static DateTime AsUtc(DateTime dt) => dt.Kind switch
        {
            DateTimeKind.Utc => dt,
            DateTimeKind.Local => dt.ToUniversalTime(),
            _ => DateTime.SpecifyKind(dt, DateTimeKind.Utc)
        };
    }
}
