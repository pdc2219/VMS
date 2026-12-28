using Microsoft.AspNetCore.Mvc;
using System.Text.RegularExpressions;
using VMS.API.DTOs;
using VMS.API.Repositories.Interfaces;
using VMS.API.Services;

namespace VMS.API.Controllers
{
    [ApiController]
    [Route("api/auth")]
    public class AuthController : ControllerBase
    {
        private readonly AuthService _authService;
        private readonly OtpService _otpService;
        private readonly IEmployeeRepository _employeeRepo;
        private readonly IAppointmentRepository _appointmentRepo;
        private readonly IEmailService _emailService;
        private readonly IConfiguration _config;

        public AuthController(
            AuthService authService,
            OtpService otpService,
            IEmployeeRepository employeeRepo,
            IAppointmentRepository appointmentRepo,
            IEmailService emailService,
            IConfiguration config)
        {
            _authService = authService;
            _otpService = otpService;
            _employeeRepo = employeeRepo;
            _appointmentRepo = appointmentRepo;
            _emailService = emailService;
            _config = config;
        }

        // POST /api/auth/login
        [HttpPost("login")]
        public async Task<IActionResult> Login([FromBody] LoginRequest req)
        {
            var result = await _authService.LoginAsync(req);
            if (result == null) return Unauthorized(new { message = "Invalid username or password" });

            var portal = req.Portal?.Trim().ToLowerInvariant();
            if (portal == "reception" && !string.Equals(result.Role, "reception", StringComparison.OrdinalIgnoreCase))
            {
                return StatusCode(403, new { message = "Access denied: Administrator accounts cannot sign in on the Reception Desk portal. Please use Admin Login." });
            }
            if (portal == "admin" && !string.Equals(result.Role, "admin", StringComparison.OrdinalIgnoreCase))
            {
                return StatusCode(403, new { message = "Access denied: This portal is reserved for System Administrators. Please use Reception Login." });
            }

            return Ok(result);
        }

        // POST /api/auth/otp/send
        [HttpPost("otp/send")]
        public async Task<IActionResult> SendOtp([FromBody] OtpRequest req)
        {
            var cleanMob = new string((req.Mobile ?? string.Empty).Where(char.IsDigit).ToArray());
            if (string.IsNullOrWhiteSpace(cleanMob))
                return BadRequest(new { message = "Valid mobile number is required." });

            // Try to find recipient email from request, employee database, or past visitor appointments
            string? recipientEmail = req.Email?.Trim();
            string? recipientName = null;

            if (string.IsNullOrWhiteSpace(recipientEmail))
            {
                if (req.ForVisitor)
                {
                    try
                    {
                        var appts = await _appointmentRepo.GetByMobileAsync(cleanMob);
                        var withEmail = appts.FirstOrDefault(a => !string.IsNullOrWhiteSpace(a.Notes) && a.Notes.Contains("[Email:", StringComparison.OrdinalIgnoreCase));
                        if (withEmail != null)
                        {
                            var match = Regex.Match(withEmail.Notes!, @"\[Email:\s*([^\]]+)\]", RegexOptions.IgnoreCase);
                            if (match.Success)
                            {
                                recipientEmail = match.Groups[1].Value.Trim();
                                recipientName = withEmail.VisitorName;
                            }
                        }
                    }
                    catch { }
                }
                else
                {
                    try
                    {
                        var employees = await _employeeRepo.GetAllAsync(null);
                        var emp = employees.FirstOrDefault(e =>
                            (!string.IsNullOrEmpty(e.Mobile) && new string(e.Mobile.Where(char.IsDigit).ToArray()).Contains(cleanMob)) ||
                            (!string.IsNullOrEmpty(req.Email) && string.Equals(e.Email, req.Email, StringComparison.OrdinalIgnoreCase)));

                        if (emp != null && !string.IsNullOrWhiteSpace(emp.Email))
                        {
                            recipientEmail = emp.Email;
                            recipientName = emp.Name;
                        }
                    }
                    catch { }
                }
            }

            if (req.ForVisitor && string.IsNullOrWhiteSpace(recipientEmail))
            {
                return BadRequest(new { message = "Email address is required to receive your verification OTP." });
            }

            var visitorOtpMinutes = _config.GetValue<int?>("LinkExpiry:OtpExpiryMinutes") ?? 3;
            if (visitorOtpMinutes <= 0) visitorOtpMinutes = 3;
            var validMinutes = req.ForVisitor ? visitorOtpMinutes : 5;
            var otp = await _otpService.GenerateOtpAsync(cleanMob, validMinutes);

            // If an email address is available, send the OTP directly to their inbox
            bool emailSent = false;
            if (!string.IsNullOrWhiteSpace(recipientEmail))
            {
                var subject = $"Your VMS Verification Code: {otp}";
                var html = $@"
<div style=""font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;"">
  <div style=""background: #09090b; padding: 18px 24px; text-align: center;"">
    <h2 style=""color: #ffffff; margin: 0; font-size: 1.25rem;"">Visitor Management System</h2>
    <p style=""color: #ea580c; font-size: 0.8rem; margin: 4px 0 0; font-weight: bold;"">SECURE LOGIN VERIFICATION</p>
  </div>
  <div style=""padding: 26px 20px; text-align: center; background: #ffffff;"">
    <p style=""font-size: 0.95rem; color: #334155; margin: 0 0 16px;"">
      Hello {System.Net.WebUtility.HtmlEncode(recipientName ?? (req.ForVisitor ? "Visitor" : "User"))},<br/>
      Your verification code to {(req.ForVisitor ? "verify your visitor access" : "sign into your account")} is:
    </p>
    <div style=""font-size: 32px; font-weight: 800; letter-spacing: 6px; color: #e60012; background: #fff5f5; border: 2px dashed #fca5a5; border-radius: 8px; padding: 12px 24px; display: inline-block; margin-bottom: 16px;"">
      {otp}
    </div>
    <p style=""font-size: 0.8rem; color: #64748b; margin: 0;"">
      This code is valid for <strong>{validMinutes} minutes</strong>. If you did not request this code, please ignore this email.
    </p>
  </div>
</div>";
                try
                {
                    emailSent = await _emailService.SendEmailAsync(recipientEmail, subject, html, recipientName);
                }
                catch { }
            }

            if (req.ForVisitor)
            {
                if (!emailSent)
                {
                    return StatusCode(500, new { message = "Could not send OTP to your email address. Please verify the email address and try again." });
                }

                return Ok(new
                {
                    message = $"Verification OTP sent to {recipientEmail}. Valid for {validMinutes} minutes.",
                    sentToEmail = recipientEmail,
                    emailSent = true,
                    expiresInSeconds = validMinutes * 60
                });
            }

            return Ok(new { 
                message = "OTP generated", 
                otp = otp, 
                sentToEmail = recipientEmail, 
                emailSent = emailSent, 
                note = "Simulated SMS — OTP also returned in API response and emailed" 
            });
        }

        // POST /api/auth/otp/verify
        [HttpPost("otp/verify")]
        public async Task<IActionResult> VerifyOtp([FromBody] OtpVerifyRequest req)
        {
            var cleanMob = new string((req.Mobile ?? string.Empty).Where(char.IsDigit).ToArray());
            var isValid = await _otpService.VerifyOtpAsync(cleanMob, req.Otp ?? string.Empty);
            if (!isValid) return BadRequest(new { message = "Invalid or expired OTP" });
            return Ok(new { message = "OTP verified successfully", verified = true });
        }

        // POST /api/auth/change-password
        [HttpPost("change-password")]
        public async Task<IActionResult> ChangePassword([FromBody] object body)
        {
            var dict = System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, string>>(body.ToString()!);
            if (dict == null) return BadRequest();

            dict.TryGetValue("username", out var username);
            dict.TryGetValue("currentPassword", out var current);
            dict.TryGetValue("newPassword", out var newPass);

            if (string.IsNullOrEmpty(username) || string.IsNullOrEmpty(current) || string.IsNullOrEmpty(newPass))
                return BadRequest(new { message = "All fields required" });

            var result = await _authService.ChangePasswordAsync(username, current, newPass);
            if (!result) return BadRequest(new { message = "Current password incorrect" });

            return Ok(new { message = "Password changed successfully" });
        }
    }
}
