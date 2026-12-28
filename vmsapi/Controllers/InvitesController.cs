using Microsoft.AspNetCore.Mvc;
using VMS.API.Data;
using VMS.API.DTOs;
using VMS.API.Models;
using VMS.API.Repositories.Interfaces;
using VMS.API.Services;

namespace VMS.API.Controllers
{
    [ApiController]
    [Route("api/invites")]
    public class InvitesController : ControllerBase
    {
        private readonly IVisitorInviteRepository _inviteRepo;
        private readonly IEmployeeRepository _employeeRepo;
        private readonly IEmailService _emailService;
        private readonly IWhatsAppService _whatsAppService;
        private readonly UrlCryptoService _crypto;
        private readonly IConfiguration _config;
        private readonly DapperContext _dapper;
        private readonly ILogger<InvitesController> _logger;

        public InvitesController(
            IVisitorInviteRepository inviteRepo,
            IEmployeeRepository employeeRepo,
            IEmailService emailService,
            IWhatsAppService whatsAppService,
            UrlCryptoService crypto,
            IConfiguration config,
            DapperContext dapper,
            ILogger<InvitesController> logger)
        {
            _inviteRepo = inviteRepo;
            _employeeRepo = employeeRepo;
            _emailService = emailService;
            _whatsAppService = whatsAppService;
            _crypto = crypto;
            _config = config;
            _dapper = dapper;
            _logger = logger;
        }

        // POST /api/invites (Host or Admin creates External / Dedicated Internal encrypted link)
        [HttpPost]
        public async Task<IActionResult> CreateAndSend([FromBody] CreateInviteLinkRequest req)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);

            var name = req.VisitorName?.Trim() ?? string.Empty;
            var email = req.VisitorEmail?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(name))
                return BadRequest(new { message = "Visitor name is required." });
            if (string.IsNullOrWhiteSpace(email))
                return BadRequest(new { message = "Visitor email is required." });

            string? cleanMobile = null;
            if (!string.IsNullOrWhiteSpace(req.VisitorMobile))
            {
                var digits = new string(req.VisitorMobile.Where(char.IsDigit).ToArray());
                if (digits.Length > 0 && digits.Length != 10)
                    return BadRequest(new { message = "Mobile number must be 10 digits (or leave blank)." });
                if (digits.Length == 10)
                    cleanMobile = digits;
            }

            var host = await _employeeRepo.GetByIdAsync(req.EmployeeId);
            if (host == null)
                return BadRequest(new { message = "Host employee not found." });

            var category = string.Equals(req.VisitorCategory?.Trim(), "Internal", StringComparison.OrdinalIgnoreCase)
                ? "Internal"
                : "External";

            var inviteExpiryMinutes = _config.GetValue<int?>("LinkExpiry:InviteExpiryMinutes")
                ?? _config.GetValue<int?>("Calendar:InviteExpiryMinutes")
                ?? 3;
            if (inviteExpiryMinutes <= 0) inviteExpiryMinutes = 3;

            var resolvedBranchId = (req.BranchId.HasValue && req.BranchId.Value > 0 ? (int?)req.BranchId.Value : null)
                ?? host.BranchId
                ?? User.GetCallerBranchId();
            if (!resolvedBranchId.HasValue || resolvedBranchId.Value <= 0)
            {
                using var conn = _dapper.CreateConnection();
                resolvedBranchId = await BranchSchemaHelper.GetDefaultBranchIdAsync(conn);
            }

            var nowUtc = DateTime.UtcNow;
            var invite = new VisitorInviteLink
            {
                Token = Guid.NewGuid().ToString("N"),
                EmployeeId = host.Id,
                VisitorName = name,
                VisitorEmail = email,
                VisitorMobile = cleanMobile,
                VisitorCategory = category,
                BranchId = resolvedBranchId,
                IsKioskScan = false,
                ExpiresAt = nowUtc.AddMinutes(inviteExpiryMinutes),
                IsUsed = false,
                CreatedAt = nowUtc
            };

            var created = await _inviteRepo.CreateAsync(invite);
            if (created.Employee == null) created.Employee = host;

            var appBaseUrl = (_config["App:BaseUrl"] ?? "https://vms.mtoria.in").TrimEnd('/');
            var dto = MapToDto(created, appBaseUrl, emailSent: false);

            bool emailSent = false;
            try
            {
                emailSent = await _emailService.SendVisitorShareInviteEmailAsync(created, host, dto.ShareUrl);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to send share invite link email to {Email}", email);
            }

            dto.EmailSent = emailSent;

            if (_whatsAppService.IsConfigured() && !string.IsNullOrWhiteSpace(created.VisitorMobile))
            {
                _ = Task.Run(async () =>
                {
                    try { await _whatsAppService.SendInviteLinkAsync(created, host, dto.ShareUrl); }
                    catch (Exception ex) { _logger.LogError(ex, "Failed to send invite WhatsApp message"); }
                });
            }

            return Ok(dto);
        }

        // GET /api/invites/branch-code?branchId=... (Returns encrypted branch token for QR Standee)
        [HttpGet("branch-code")]
        public async Task<IActionResult> GetBranchScanCode([FromQuery] int? branchId = null)
        {
            var effectiveBranchId = User.ResolveEffectiveBranchId(branchId);
            if (!effectiveBranchId.HasValue || effectiveBranchId.Value <= 0)
            {
                using var conn = _dapper.CreateConnection();
                effectiveBranchId = await BranchSchemaHelper.GetDefaultBranchIdAsync(conn);
            }

            if (!effectiveBranchId.HasValue || effectiveBranchId.Value <= 0)
            {
                return Ok(new { branchId = (int?)null, scanCode = string.Empty });
            }

            return Ok(new
            {
                branchId = effectiveBranchId.Value,
                scanCode = _crypto.EncryptBranchScan(effectiveBranchId.Value)
            });
        }

        // POST or GET /api/invites/kiosk-scan (Standee QR scan issues fresh encrypted single-use session link)
        [HttpPost("kiosk-scan")]
        [HttpGet("kiosk-scan")]
        public async Task<IActionResult> CreateKioskScanLink([FromQuery] string? b = null, [FromQuery] int? branchId = null)
        {
            try
            {
                int? resolvedBranchId = null;
                if (!string.IsNullOrWhiteSpace(b) && _crypto.TryDecryptBranchScan(b, out var decodedBranchId))
                {
                    resolvedBranchId = decodedBranchId;
                }
                else if (branchId.HasValue && branchId.Value > 0)
                {
                    resolvedBranchId = branchId.Value;
                }
                else if (User.GetCallerBranchId() is int callerBranchId)
                {
                    resolvedBranchId = callerBranchId;
                }
                else
                {
                    using var conn = _dapper.CreateConnection();
                    resolvedBranchId = await BranchSchemaHelper.GetDefaultBranchIdAsync(conn);
                }

                var expiryMinutes = _config.GetValue<int?>("LinkExpiry:KioskScanExpiryMinutes")
                    ?? _config.GetValue<int?>("Calendar:KioskScanExpiryMinutes")
                    ?? 2;
                if (expiryMinutes <= 0) expiryMinutes = 2;

                var nowUtc = DateTime.UtcNow;
                var invite = new VisitorInviteLink
                {
                    Token = Guid.NewGuid().ToString("N"),
                    EmployeeId = null,
                    VisitorName = string.Empty,
                    VisitorEmail = string.Empty,
                    VisitorMobile = null,
                    VisitorCategory = "External",
                    BranchId = resolvedBranchId,
                    IsKioskScan = true,
                    ExpiresAt = nowUtc.AddMinutes(expiryMinutes),
                    IsUsed = false,
                    CreatedAt = nowUtc
                };

                var created = await _inviteRepo.CreateAsync(invite);
                var appBaseUrl = (_config["App:BaseUrl"] ?? "https://vms.mtoria.in").TrimEnd('/');
                return Ok(MapToDto(created, appBaseUrl, emailSent: false));
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to create kiosk scan session link.");
                return StatusCode(500, new { message = "Failed to initialize QR scan session: " + ex.Message });
            }
        }

        // GET /api/invites/{code} (Accepts encrypted code OR raw token)
        [HttpGet("{code}")]
        public async Task<IActionResult> ValidateToken(string code)
        {
            if (string.IsNullOrWhiteSpace(code))
                return BadRequest(new { valid = false, reason = "invalid", message = "Invite link is invalid." });

            var trimmed = code.Trim();
            string rawToken = trimmed;
            if (_crypto.TryDecryptInvite(trimmed, out var decryptedToken, out _, out _))
            {
                rawToken = decryptedToken;
            }

            var invite = await _inviteRepo.GetByTokenAsync(rawToken);
            if (invite == null)
                return NotFound(new { valid = false, reason = "invalid", message = "This link is invalid or has expired." });

            var appBaseUrl = (_config["App:BaseUrl"] ?? "https://vms.mtoria.in").TrimEnd('/');
            return Ok(MapToDto(invite, appBaseUrl, emailSent: true));
        }

        // GET /api/invites/by-employee/{employeeId}
        [HttpGet("by-employee/{employeeId}")]
        public async Task<IActionResult> GetByEmployee(int employeeId)
        {
            var list = await _inviteRepo.GetByEmployeeIdAsync(employeeId);
            var appBaseUrl = (_config["App:BaseUrl"] ?? "https://vms.mtoria.in").TrimEnd('/');
            return Ok(list.Select(i => MapToDto(i, appBaseUrl, emailSent: true)));
        }

        // GET /api/invites/recent (Admin or Reception view of recent shared links)
        [HttpGet("recent")]
        public async Task<IActionResult> GetRecent([FromQuery] int? branchId = null)
        {
            var effectiveBranchId = User.ResolveEffectiveBranchId(branchId);
            var list = await _inviteRepo.GetRecentAsync();
            if (effectiveBranchId.HasValue)
            {
                list = list.Where(i => (i.BranchId ?? i.Employee?.BranchId) == effectiveBranchId.Value).ToList();
            }
            var appBaseUrl = (_config["App:BaseUrl"] ?? "https://vms.mtoria.in").TrimEnd('/');
            return Ok(list.Select(i => MapToDto(i, appBaseUrl, emailSent: true)));
        }

        private VisitorInviteDto MapToDto(VisitorInviteLink i, string appBaseUrl, bool emailSent)
        {
            var expiresUtc = DateTime.SpecifyKind(i.ExpiresAt, DateTimeKind.Utc);
            var createdUtc = DateTime.SpecifyKind(i.CreatedAt, DateTimeKind.Utc);
            var nowUtc = DateTime.UtcNow;
            var isExpired = nowUtc > expiresUtc;
            var remaining = isExpired || i.IsUsed ? 0 : Math.Max(0, (int)Math.Ceiling((expiresUtc - nowUtc).TotalSeconds));
            var reason = i.IsUsed ? "used" : isExpired ? "expired" : null;
            var category = string.Equals(i.VisitorCategory, "Internal", StringComparison.OrdinalIgnoreCase) ? "Internal" : "External";

            var encryptedCode = _crypto.EncryptInvite(i.Token, category, i.IsKioskScan);
            var routePrefix = category == "Internal" ? "iv" : "v";

            return new VisitorInviteDto
            {
                Id = i.Id,
                Token = i.Token,
                EncryptedCode = encryptedCode,
                EmployeeId = i.EmployeeId,
                EmployeeName = i.Employee?.Name,
                EmployeeDepartment = i.Employee?.Department,
                VisitorName = i.VisitorName,
                VisitorEmail = i.VisitorEmail,
                VisitorMobile = i.VisitorMobile,
                VisitorCategory = category,
                BranchId = i.BranchId ?? i.Employee?.BranchId,
                BranchName = i.BranchName ?? i.Employee?.BranchName,
                IsKioskScan = i.IsKioskScan,
                ExpiresAt = expiresUtc,
                CreatedAt = createdUtc,
                IsUsed = i.IsUsed,
                IsExpired = isExpired,
                Valid = !i.IsUsed && !isExpired,
                Reason = reason,
                RemainingSeconds = remaining,
                ShareUrl = $"{appBaseUrl}/{routePrefix}/{encryptedCode}",
                EmailSent = emailSent
            };
        }
    }
}
