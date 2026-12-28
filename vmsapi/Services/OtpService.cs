using System.Collections.Concurrent;

namespace VMS.API.Services
{
    /// <summary>
    /// Simulated OTP Service — generates random 4-digit OTP stored in memory.
    /// Replace SendOtpAsync() with MSG91/Twilio call for real SMS integration.
    /// </summary>
    public class OtpService
    {
        // Thread-safe in-memory OTP store: mobile → (otp, expiry)
        private static readonly ConcurrentDictionary<string, (string Otp, DateTime Expiry)> _otpStore = new();
        private readonly ILogger<OtpService> _logger;

        public OtpService(ILogger<OtpService> logger)
        {
            _logger = logger;
        }

        public Task<string> GenerateOtpAsync(string mobile, int validMinutes = 3)
        {
            var key = mobile.Trim();
            var otp = Random.Shared.Next(1000, 9999).ToString();
            var expiry = DateTime.UtcNow.AddMinutes(validMinutes > 0 ? validMinutes : 3);

            _otpStore[key] = (otp, expiry);

            // ── REAL SMS INTEGRATION POINT ────────────────────────────────
            // await _smsService.SendAsync(mobile, $"Your VMS OTP is: {otp}. Valid for {validMinutes} mins.");
            // ─────────────────────────────────────────────────────────────

            _logger.LogInformation("OTP generated for {Mobile} (valid {Mins} mins)", key, validMinutes);
            return Task.FromResult(otp);
        }

        public Task<bool> VerifyOtpAsync(string mobile, string otp)
        {
            var key = mobile.Trim();
            if (!_otpStore.TryGetValue(key, out var stored))
                return Task.FromResult(false);

            if (DateTime.UtcNow > stored.Expiry)
            {
                _otpStore.TryRemove(key, out _);
                return Task.FromResult(false);
            }

            var isValid = string.Equals(stored.Otp, otp.Trim(), StringComparison.Ordinal);
            if (isValid) _otpStore.TryRemove(key, out _);  // One-time use

            return Task.FromResult(isValid);
        }
    }
}
