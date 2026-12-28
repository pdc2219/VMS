using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Data;
using System.Text.Json;
using System.Text.Json.Nodes;
using VMS.API.Data;
using VMS.API.DTOs;

namespace VMS.API.Controllers
{
    [ApiController]
    [Route("api/settings")]
    public class SettingsController : ControllerBase
    {
        private readonly DapperContext _dapper;
        private readonly Services.IEmailService _emailService;
        private readonly Services.IWhatsAppService _whatsAppService;
        private readonly Repositories.Interfaces.IAppointmentRepository _appointmentRepo;
        private readonly IConfiguration _config;
        private readonly IWebHostEnvironment _env;

        public SettingsController(
            DapperContext dapper,
            Services.IEmailService emailService,
            Services.IWhatsAppService whatsAppService,
            Repositories.Interfaces.IAppointmentRepository appointmentRepo,
            IConfiguration config,
            IWebHostEnvironment env)
        {
            _dapper = dapper;
            _emailService = emailService;
            _whatsAppService = whatsAppService;
            _appointmentRepo = appointmentRepo;
            _config = config;
            _env = env;
        }

        // GET /api/settings
        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            using var conn = _dapper.CreateConnection();
            var settings = await conn.QueryAsync<SettingDto>(
                "sp_Settings_GetAll",
                commandType: CommandType.StoredProcedure
            );
            return Ok(settings);
        }

        // GET /api/settings/{key}
        [HttpGet("{key}")]
        public async Task<IActionResult> GetByKey(string key)
        {
            using var conn = _dapper.CreateConnection();
            var setting = await conn.QueryFirstOrDefaultAsync<SettingDto>(
                "sp_Settings_GetByKey",
                new { Key = key },
                commandType: CommandType.StoredProcedure
            );
            if (setting == null) return NotFound();
            return Ok(setting);
        }

        // PUT /api/settings/{key} & POST /api/settings/{key}
        [HttpPut("{key}")]
        [HttpPost("{key}")]
        public async Task<IActionResult> Update(string key, [FromBody] SettingDto dto)
        {
            using var conn = _dapper.CreateConnection();
            var setting = await conn.QueryFirstOrDefaultAsync<SettingDto>(
                "sp_Settings_Upsert",
                new { Key = key, Value = dto.Value },
                commandType: CommandType.StoredProcedure
            );
            return Ok(setting ?? new SettingDto { Key = key, Value = dto.Value });
        }

        // PUT /api/settings/bulk & POST /api/settings/bulk
        [HttpPut("bulk")]
        [HttpPost("bulk")]
        public async Task<IActionResult> BulkUpdate([FromBody] List<SettingDto> settings)
        {
            using var conn = _dapper.CreateConnection();
            foreach (var dto in settings)
            {
                await conn.ExecuteAsync(
                    "sp_Settings_Upsert",
                    new { Key = dto.Key, Value = dto.Value },
                    commandType: CommandType.StoredProcedure
                );
            }
            return Ok(new { message = "Settings updated" });
        }

        // GET /api/settings/email (Authenticated Admin reads current MailRelay from appsettings)
        [Authorize]
        [HttpGet("email")]
        public IActionResult GetEmailSettings()
        {
            return Ok(new MailRelaySettingsDto
            {
                Enabled = _config.GetValue<bool>("MailRelay:Enabled", true),
                Host = _config["MailRelay:Host"] ?? "smtp.gmail.com",
                Port = _config.GetValue<int>("MailRelay:Port", 587),
                EnableSsl = _config.GetValue<bool>("MailRelay:EnableSsl", true),
                SenderEmail = _config["MailRelay:SenderEmail"] ?? string.Empty,
                SenderName = _config["MailRelay:SenderName"] ?? "Visitor Management System",
                Username = _config["MailRelay:Username"] ?? string.Empty,
                Password = _config["MailRelay:Password"] ?? string.Empty
            });
        }

        // GET /api/settings/expiry (Public read so invite/QR/OTP UI reflects live configured minutes)
        [HttpGet("expiry")]
        public IActionResult GetExpirySettings()
        {
            var inviteMins = _config.GetValue<int?>("LinkExpiry:InviteExpiryMinutes")
                ?? _config.GetValue<int?>("Calendar:InviteExpiryMinutes")
                ?? 3;
            var kioskMins = _config.GetValue<int?>("LinkExpiry:KioskScanExpiryMinutes")
                ?? _config.GetValue<int?>("Calendar:KioskScanExpiryMinutes")
                ?? 2;
            var otpMins = _config.GetValue<int?>("LinkExpiry:OtpExpiryMinutes") ?? 3;

            return Ok(new LinkExpirySettingsDto
            {
                InviteExpiryMinutes = Math.Max(1, inviteMins),
                KioskScanExpiryMinutes = Math.Max(1, kioskMins),
                OtpExpiryMinutes = Math.Max(1, otpMins)
            });
        }

        // PUT /api/settings/expiry & POST /api/settings/expiry (Updates LinkExpiry in appsettings.json & reloads live)
        [Authorize]
        [HttpPut("expiry")]
        [HttpPost("expiry")]
        public async Task<IActionResult> UpdateExpirySettings([FromBody] LinkExpirySettingsDto req)
        {
            if (req.InviteExpiryMinutes < 1 || req.InviteExpiryMinutes > 1440)
                return BadRequest(new { message = "Invite link expiry must be between 1 and 1440 minutes." });
            if (req.KioskScanExpiryMinutes < 1 || req.KioskScanExpiryMinutes > 1440)
                return BadRequest(new { message = "QR scan session expiry must be between 1 and 1440 minutes." });
            if (req.OtpExpiryMinutes < 1 || req.OtpExpiryMinutes > 60)
                return BadRequest(new { message = "OTP expiry must be between 1 and 60 minutes." });

            try
            {
                var expiryObj = new JsonObject
                {
                    ["InviteExpiryMinutes"] = req.InviteExpiryMinutes,
                    ["KioskScanExpiryMinutes"] = req.KioskScanExpiryMinutes,
                    ["OtpExpiryMinutes"] = req.OtpExpiryMinutes
                };

                var updatedFiles = await UpdateAppSettingsSectionAsync("LinkExpiry", expiryObj);
                return Ok(new
                {
                    message = $"Link & OTP expiry updated in {string.Join(" & ", updatedFiles)} and applied live.",
                    updatedFiles,
                    settings = req
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Failed to write appsettings.json (ensure folder write permission on server): " + ex.Message });
            }
        }

        // PUT /api/settings/email & POST /api/settings/email (Updates MailRelay in appsettings.json + appsettings.Production.json and reloads config)
        [Authorize]
        [HttpPut("email")]
        [HttpPost("email")]
        public async Task<IActionResult> UpdateEmailSettings([FromBody] MailRelaySettingsDto req)
        {
            if (string.IsNullOrWhiteSpace(req.Host))
                return BadRequest(new { message = "SMTP Host is required." });
            if (req.Port <= 0)
                return BadRequest(new { message = "Valid SMTP Port is required." });
            if (string.IsNullOrWhiteSpace(req.SenderEmail))
                return BadRequest(new { message = "Sender Email is required." });

            var existingPassword = _config["MailRelay:Password"] ?? string.Empty;
            var finalPassword = string.IsNullOrEmpty(req.Password) ? existingPassword : req.Password;

            try
            {
                var mailObj = new JsonObject
                {
                    ["Enabled"] = req.Enabled,
                    ["Host"] = req.Host.Trim(),
                    ["Port"] = req.Port,
                    ["EnableSsl"] = req.EnableSsl,
                    ["SenderEmail"] = req.SenderEmail.Trim(),
                    ["SenderName"] = string.IsNullOrWhiteSpace(req.SenderName) ? "Visitor Management System" : req.SenderName.Trim(),
                    ["Username"] = string.IsNullOrWhiteSpace(req.Username) ? req.SenderEmail.Trim() : req.Username.Trim(),
                    ["Password"] = finalPassword
                };

                var updatedFiles = await UpdateAppSettingsSectionAsync("MailRelay", mailObj);

                return Ok(new
                {
                    message = $"SMTP settings updated in {string.Join(" & ", updatedFiles)} and reloaded live.",
                    updatedFiles
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Failed to write appsettings.json (ensure folder write permission on server): " + ex.Message });
            }
        }

        private async Task<List<string>> UpdateAppSettingsSectionAsync(string sectionName, JsonObject sectionValue)
        {
            var rootPath = _env.ContentRootPath;
            var targets = new[]
            {
                Path.Combine(rootPath, "appsettings.json"),
                Path.Combine(rootPath, "appsettings.Production.json")
            };

            var updatedFiles = new List<string>();
            foreach (var filePath in targets)
            {
                if (!System.IO.File.Exists(filePath)) continue;

                var raw = await System.IO.File.ReadAllTextAsync(filePath);
                var rootNode = JsonNode.Parse(raw) as JsonObject ?? new JsonObject();
                rootNode[sectionName] = sectionValue.DeepClone();

                var formatted = rootNode.ToJsonString(new JsonSerializerOptions { WriteIndented = true });
                await System.IO.File.WriteAllTextAsync(filePath, formatted);
                updatedFiles.Add(Path.GetFileName(filePath));
            }

            if (_config is IConfigurationRoot configRoot)
            {
                configRoot.Reload();
            }

            return updatedFiles;
        }

        // POST /api/settings/test-email
        [HttpPost("test-email")]
        public async Task<IActionResult> TestEmail([FromBody] TestEmailRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.To))
                return BadRequest(new { message = "Recipient email 'to' is required." });

            var success = await _emailService.TestConnectionAsync(req.To);
            if (success)
                return Ok(new { message = $"Test email sent successfully to {req.To} via Mail Relay." });
            else
                return StatusCode(500, new { message = "Failed to send test email. Please check Mail Relay host/port configuration." });
        }

        // GET /api/settings/whatsapp (Authenticated Admin reads Meta WhatsApp Cloud API configuration)
        [Authorize]
        [HttpGet("whatsapp")]
        public IActionResult GetWhatsAppSettings()
        {
            var apiBaseUrl = (_config["App:ApiUrl"] ?? "https://vmsapi.mtoria.in").TrimEnd('/');
            var accessToken = _config["WhatsApp:AccessToken"] ?? string.Empty;
            var appSecret = _config["WhatsApp:AppSecret"] ?? string.Empty;

            return Ok(new WhatsAppSettingsDto
            {
                Enabled = _config.GetValue<bool>("WhatsApp:Enabled", false),
                GraphApiVersion = _config["WhatsApp:GraphApiVersion"] ?? "v22.0",
                PhoneNumberId = _config["WhatsApp:PhoneNumberId"] ?? "1491407000730420",
                WabaId = _config["WhatsApp:WabaId"] ?? "1770584161333750",
                AccessToken = string.Empty, // never echo secret token back in clear text
                VerifyToken = _config["WhatsApp:VerifyToken"] ?? "poorvi_vms_verify_2026",
                AppSecret = string.Empty,
                RequireSignature = _config.GetValue<bool>("WhatsApp:RequireSignature", false),
                LanguageCode = _config["WhatsApp:LanguageCode"] ?? "en",
                HostApprovalTemplate = _config["WhatsApp:HostApprovalTemplate"] ?? "vms_visitor_approval",
                VisitorPassTemplate = _config["WhatsApp:VisitorPassTemplate"] ?? "vms_visitorpass",
                InviteTemplate = _config["WhatsApp:InviteTemplate"] ?? string.Empty,
                DefaultCountryCode = _config["WhatsApp:DefaultCountryCode"] ?? "91",
                CallbackUrl = $"{apiBaseUrl}/api/webhooks/whatsapp",
                HasAccessToken = !string.IsNullOrWhiteSpace(accessToken),
                HasAppSecret = !string.IsNullOrWhiteSpace(appSecret)
            });
        }

        // PUT /api/settings/whatsapp & POST /api/settings/whatsapp
        [Authorize]
        [HttpPut("whatsapp")]
        [HttpPost("whatsapp")]
        public async Task<IActionResult> UpdateWhatsAppSettings([FromBody] WhatsAppSettingsDto req)
        {
            if (string.IsNullOrWhiteSpace(req.PhoneNumberId))
                return BadRequest(new { message = "Phone Number ID is required." });
            if (string.IsNullOrWhiteSpace(req.VerifyToken))
                return BadRequest(new { message = "Webhook Verify Token is required." });

            var existingToken = _config["WhatsApp:AccessToken"] ?? string.Empty;
            var existingSecret = _config["WhatsApp:AppSecret"] ?? string.Empty;
            var finalToken = string.IsNullOrWhiteSpace(req.AccessToken) ? existingToken : req.AccessToken.Trim();
            var finalSecret = string.IsNullOrWhiteSpace(req.AppSecret) ? existingSecret : req.AppSecret.Trim();

            try
            {
                var waObj = new JsonObject
                {
                    ["Enabled"] = req.Enabled,
                    ["GraphApiVersion"] = string.IsNullOrWhiteSpace(req.GraphApiVersion) ? "v22.0" : req.GraphApiVersion.Trim(),
                    ["PhoneNumberId"] = req.PhoneNumberId.Trim(),
                    ["WabaId"] = string.IsNullOrWhiteSpace(req.WabaId) ? "1770584161333750" : req.WabaId.Trim(),
                    ["AccessToken"] = finalToken,
                    ["VerifyToken"] = req.VerifyToken.Trim(),
                    ["AppSecret"] = finalSecret,
                    ["RequireSignature"] = req.RequireSignature || !string.IsNullOrWhiteSpace(finalSecret),
                    ["LanguageCode"] = string.IsNullOrWhiteSpace(req.LanguageCode) ? "en" : req.LanguageCode.Trim(),
                    ["HostApprovalTemplate"] = string.IsNullOrWhiteSpace(req.HostApprovalTemplate) ? "vms_visitor_approval" : req.HostApprovalTemplate.Trim(),
                    ["VisitorPassTemplate"] = string.IsNullOrWhiteSpace(req.VisitorPassTemplate) ? "vms_visitorpass" : req.VisitorPassTemplate.Trim(),
                    ["InviteTemplate"] = (req.InviteTemplate ?? string.Empty).Trim(),
                    ["DefaultCountryCode"] = string.IsNullOrWhiteSpace(req.DefaultCountryCode) ? "91" : req.DefaultCountryCode.Trim().TrimStart('+')
                };

                var updatedFiles = await UpdateAppSettingsSectionAsync("WhatsApp", waObj);
                return Ok(new
                {
                    message = $"WhatsApp Cloud API settings updated in {string.Join(" & ", updatedFiles)} and applied live.",
                    updatedFiles
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Failed to update WhatsApp settings in appsettings.json: " + ex.Message });
            }
        }

        // POST /api/settings/test-whatsapp
        [Authorize]
        [HttpPost("test-whatsapp")]
        public async Task<IActionResult> TestWhatsApp([FromBody] TestWhatsAppRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.To))
                return BadRequest(new { message = "Recipient WhatsApp mobile number is required." });

            Models.Appointment? sampleAppt = null;
            if (req.AppointmentId.HasValue && req.AppointmentId.Value > 0)
            {
                sampleAppt = await _appointmentRepo.GetByIdAsync(req.AppointmentId.Value);
            }

            var result = await _whatsAppService.SendTestAsync(req.To, req.TemplateName, req.Message, sampleAppt, sampleAppt?.Employee);
            if (result.Success)
            {
                return Ok(new
                {
                    message = $"WhatsApp test sent successfully (Message ID: {result.MessageId ?? "ok"}).",
                    messageId = result.MessageId,
                    mediaId = result.MediaId
                });
            }

            return StatusCode(502, new
            {
                message = "WhatsApp Cloud API returned an error: " + (result.Error ?? "Unknown error")
            });
        }
    }
}
