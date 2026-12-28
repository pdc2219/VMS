using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using VMS.API.Models;
using VMS.API.Repositories.Interfaces;
using VMS.API.Services;

namespace VMS.API.Controllers
{
    [ApiController]
    [Route("api/whatsapp")]
    public class WhatsAppWebhookController : ControllerBase
    {
        private readonly IConfiguration _config;
        private readonly IAppointmentRepository _appointmentRepo;
        private readonly IEmployeeRepository _employeeRepo;
        private readonly VisitorService _visitorService;
        private readonly IEmailService _emailService;
        private readonly IWhatsAppService _whatsAppService;
        private readonly UrlCryptoService _crypto;
        private readonly ILogger<WhatsAppWebhookController> _logger;

        public WhatsAppWebhookController(
            IConfiguration config,
            IAppointmentRepository appointmentRepo,
            IEmployeeRepository employeeRepo,
            VisitorService visitorService,
            IEmailService emailService,
            IWhatsAppService whatsAppService,
            UrlCryptoService crypto,
            ILogger<WhatsAppWebhookController> logger)
        {
            _config = config;
            _appointmentRepo = appointmentRepo;
            _employeeRepo = employeeRepo;
            _visitorService = visitorService;
            _emailService = emailService;
            _whatsAppService = whatsAppService;
            _crypto = crypto;
            _logger = logger;
        }

        // GET /api/webhooks/whatsapp (also aliased at /api/whatsapp/webhook)
        [AllowAnonymous]
        [HttpGet("/api/webhooks/whatsapp")]
        [HttpGet("webhook")]
        public IActionResult VerifyWebhook(
            [FromQuery(Name = "hub.mode")] string? mode,
            [FromQuery(Name = "hub.verify_token")] string? verifyToken,
            [FromQuery(Name = "hub.challenge")] string? challenge)
        {
            if (!_config.GetValue<bool>("WhatsApp:Enabled", false))
                return NotFound();

            var expectedToken = (_config["WhatsApp:VerifyToken"] ?? "poorvi_vms_verify_2026").Trim();
            if (string.Equals(mode, "subscribe", StringComparison.OrdinalIgnoreCase)
                && !string.IsNullOrEmpty(expectedToken)
                && !string.IsNullOrEmpty(challenge)
                && string.Equals(verifyToken?.Trim(), expectedToken, StringComparison.Ordinal))
            {
                _whatsAppService.RecordWebhookLog("WEBHOOK_VERIFY", "Meta", true, "Subscription verified.");
                return Content(challenge, "text/plain");
            }

            _whatsAppService.RecordWebhookLog("WEBHOOK_VERIFY", "Meta", false, $"Token mismatch (mode={mode})");
            return Unauthorized("Forbidden: Invalid verify_token");
        }

        // POST /api/webhooks/whatsapp (also aliased at /api/whatsapp/webhook)
        [AllowAnonymous]
        [HttpPost("/api/webhooks/whatsapp")]
        [HttpPost("webhook")]
        public async Task<IActionResult> ReceiveWebhook()
        {
            if (!_config.GetValue<bool>("WhatsApp:Enabled", false))
                return Ok(new { received = false, disabled = true });

            byte[] rawBytes;
            using (var ms = new MemoryStream())
            {
                await Request.Body.CopyToAsync(ms);
                rawBytes = ms.ToArray();
            }

            var rawBody = Encoding.UTF8.GetString(rawBytes);
            var appSecret = (_config["WhatsApp:AppSecret"] ?? string.Empty).Trim();
            var requireSignature = _config.GetValue<bool>("WhatsApp:RequireSignature", false);
            var sigHeader = Request.Headers["X-Hub-Signature-256"].FirstOrDefault();
            var signatureVerified = false;

            if (!string.IsNullOrEmpty(appSecret))
            {
                if (!VerifyMetaSignature(rawBytes, sigHeader, appSecret))
                {
                    _logger.LogWarning("Blocked WhatsApp webhook request due to invalid/missing X-Hub-Signature-256 header.");
                    _whatsAppService.RecordWebhookLog("WEBHOOK_SIG_BLOCKED", "Meta", false, "Invalid or missing X-Hub-Signature-256");
                    _whatsAppService.RecordSamplePayload(rawBody, false, "BLOCKED_INVALID_SIGNATURE");
                    return Unauthorized(new { message = "Invalid X-Hub-Signature-256" });
                }
                signatureVerified = true;
            }
            else if (requireSignature)
            {
                _logger.LogWarning("Blocked WhatsApp webhook request: RequireSignature is enabled but WhatsApp:AppSecret is empty.");
                _whatsAppService.RecordWebhookLog("WEBHOOK_SIG_BLOCKED", "Meta", false, "RequireSignature=true but AppSecret is not configured");
                return Unauthorized(new { message = "Webhook signature verification required: configure WhatsApp:AppSecret" });
            }

            if (string.IsNullOrWhiteSpace(rawBody))
                return Ok(new { received = true });

            _logger.LogInformation("WhatsApp Webhook POST received ({Bytes} bytes, sigVerified={Sig}): {Payload}", rawBytes.Length, signatureVerified, rawBody);
            _whatsAppService.RecordSamplePayload(rawBody, signatureVerified);

            try
            {
                using var doc = JsonDocument.Parse(rawBody);
                if (!doc.RootElement.TryGetProperty("entry", out var entries) || entries.ValueKind != JsonValueKind.Array)
                    return Ok(new { received = true });

                foreach (var entry in entries.EnumerateArray())
                {
                    if (!entry.TryGetProperty("changes", out var changes) || changes.ValueKind != JsonValueKind.Array)
                        continue;

                    foreach (var change in changes.EnumerateArray())
                    {
                        if (!change.TryGetProperty("value", out var value))
                            continue;

                        if (value.TryGetProperty("messages", out var messages) && messages.ValueKind == JsonValueKind.Array)
                        {
                            foreach (var msg in messages.EnumerateArray())
                            {
                                await HandleInboundMessageAsync(msg);
                            }
                        }

                        if (value.TryGetProperty("statuses", out var statuses) && statuses.ValueKind == JsonValueKind.Array)
                        {
                            foreach (var st in statuses.EnumerateArray())
                            {
                                var wamid = st.TryGetProperty("id", out var idEl) ? idEl.GetString() : null;
                                var statusName = st.TryGetProperty("status", out var sEl) ? sEl.GetString() : "unknown";
                                var recipient = st.TryGetProperty("recipient_id", out var rEl) ? rEl.GetString() : "-";

                                DateTime? statusUtc = null;
                                if (st.TryGetProperty("timestamp", out var tsEl))
                                {
                                    var tsRaw = tsEl.ValueKind == JsonValueKind.String ? tsEl.GetString() : tsEl.GetRawText();
                                    if (long.TryParse(tsRaw, out var unixSec) && unixSec > 0)
                                        statusUtc = DateTimeOffset.FromUnixTimeSeconds(unixSec).UtcDateTime;
                                }

                                string? errorDetail = null;
                                if (st.TryGetProperty("errors", out var errsEl) && errsEl.ValueKind == JsonValueKind.Array && errsEl.GetArrayLength() > 0)
                                {
                                    var firstErr = errsEl[0];
                                    var code = firstErr.TryGetProperty("code", out var cEl) ? cEl.GetRawText() : "";
                                    var title = firstErr.TryGetProperty("title", out var tEl) ? tEl.GetString() : "";
                                    var msgTxt = firstErr.TryGetProperty("message", out var mEl) ? mEl.GetString() : "";
                                    var details = firstErr.TryGetProperty("error_data", out var edEl) && edEl.TryGetProperty("details", out var dEl)
                                        ? dEl.GetString()
                                        : "";
                                    errorDetail = string.Join(" ", new[] { code, title, msgTxt, details }.Where(s => !string.IsNullOrWhiteSpace(s)));
                                }

                                _logger.LogInformation("WhatsApp status update: wamid={Wamid} status={Status} recipient={Recipient} err={Err}", wamid, statusName, recipient, errorDetail);
                                _whatsAppService.UpdateMessageStatus(wamid, statusName ?? "unknown", recipient, errorDetail, statusUtc);
                            }
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error processing WhatsApp webhook payload.");
                _whatsAppService.RecordWebhookLog("WEBHOOK_ERROR", "Meta", false, ex.Message);
            }

            return Ok(new { received = true });
        }

        // GET /api/whatsapp/pass-image/{code} (Public encrypted Gate Pass PNG URL for Meta media headers or previews)
        [AllowAnonymous]
        [HttpGet("pass-image/{code}")]
        public async Task<IActionResult> GetPassImage(string code)
        {
            if (!_crypto.TryDecryptPassLink(code, out var appointmentId, out _))
                return BadRequest(new { message = "Invalid pass image code." });

            var appt = await _appointmentRepo.GetByIdAsync(appointmentId);
            if (appt == null) return NotFound();

            var host = appt.Employee ?? (appt.EmployeeId.HasValue ? await _employeeRepo.GetByIdAsync(appt.EmployeeId.Value) : null);
            var pngBytes = PassImageRenderer.RenderAppointmentPassPng(appt, host);
            return File(pngBytes, "image/png");
        }

        // GET /api/whatsapp/logs (Admin debug logs for outbound sends & inbound Meta webhook callbacks)
        [Authorize]
        [HttpGet("logs")]
        public IActionResult GetLogs()
        {
            return Ok(_whatsAppService.GetRecentLogs());
        }

        // GET /api/whatsapp/statuses (Admin tracking of sent/delivered/read/failed by wamid)
        [Authorize]
        [HttpGet("statuses")]
        public IActionResult GetStatuses()
        {
            return Ok(_whatsAppService.GetRecentStatuses());
        }

        private async Task HandleInboundMessageAsync(JsonElement msg)
        {
            var from = msg.TryGetProperty("from", out var fromEl) ? (fromEl.GetString() ?? string.Empty) : string.Empty;
            var msgType = msg.TryGetProperty("type", out var typeEl) ? (typeEl.GetString() ?? string.Empty) : string.Empty;

            string? actionPayload = null;
            string? actionLabel = null;

            if (msgType == "button" && msg.TryGetProperty("button", out var btn))
            {
                actionPayload = btn.TryGetProperty("payload", out var pEl) ? pEl.GetString() : null;
                actionLabel = btn.TryGetProperty("text", out var tEl) ? tEl.GetString() : null;
            }
            else if (msgType == "interactive" && msg.TryGetProperty("interactive", out var inter))
            {
                if (inter.TryGetProperty("button_reply", out var br))
                {
                    actionPayload = br.TryGetProperty("id", out var idEl) ? idEl.GetString() : null;
                    actionLabel = br.TryGetProperty("title", out var ttlEl) ? ttlEl.GetString() : null;
                }
                else if (inter.TryGetProperty("list_reply", out var lr))
                {
                    actionPayload = lr.TryGetProperty("id", out var lidEl) ? lidEl.GetString() : null;
                    actionLabel = lr.TryGetProperty("title", out var lttlEl) ? lttlEl.GetString() : null;
                }
            }
            else if (msgType == "text" && msg.TryGetProperty("text", out var txt))
            {
                actionLabel = txt.TryGetProperty("body", out var bodyEl) ? bodyEl.GetString() : null;
                actionPayload = actionLabel;
            }

            var rawAction = (actionPayload ?? actionLabel ?? string.Empty).Trim();
            _whatsAppService.RecordWebhookLog($"MSG:{msgType}", from, true, $"payload={actionPayload ?? "-"} | text={actionLabel ?? "-"}");

            if (string.IsNullOrWhiteSpace(rawAction)) return;

            var upper = rawAction.ToUpperInvariant();

            // Support APPROVE_VMS-123, REJECT_VMS-123, APPROVE_VMS-PASS-00123, APPROVE_123, EXTEND_VMS-123, CHECKOUT_VMS-123
            var idMatch = Regex.Match(upper, @"(APPROVE|REJECT|EXTEND|CHECKOUT)(?:[_\-\s]+VMS(?:[_\-\s]+PASS)?)?[_\-:\s]+0*(\d+)");
            if (idMatch.Success)
            {
                var cmd = idMatch.Groups[1].Value;
                var targetId = int.Parse(idMatch.Groups[2].Value);
                await ExecuteCommandAsync(cmd, targetId, from);
                return;
            }

            // Do not mutate real pending appointments for synthetic non-numeric Meta sample payloads (e.g. APPROVE_VMS-SAMPLE / TEST)
            if (upper.Contains("SAMPLE") || upper.Contains("TEST_PAYLOAD"))
                return;

            // Fallback when Meta template quick reply sends only button text ("Approve" / "Reject") without an ID suffix:
            // resolve the latest pending appointment assigned to the host phone number that replied.
            string? fallbackCmd = upper.Contains("APPROVE") || upper == "YES" || upper.Contains("ACCEPT")
                ? "APPROVE"
                : (upper.Contains("REJECT") || upper.Contains("DECLINE") || upper == "NO" ? "REJECT" : null);

            if (fallbackCmd != null)
            {
                var fromLast10 = LastTenDigits(from);
                var employees = await _employeeRepo.GetAllAsync(null, null);
                var matchedHost = employees.FirstOrDefault(e => LastTenDigits(e.Mobile) == fromLast10);

                var pending = await _appointmentRepo.GetAllAsync("pending", null, null);
                var targetAppt = matchedHost != null
                    ? pending.FirstOrDefault(a => a.EmployeeId == matchedHost.Id)
                    : pending.FirstOrDefault();

                if (targetAppt != null)
                {
                    await ExecuteCommandAsync(fallbackCmd, targetAppt.Id, from);
                }
                else
                {
                    await _whatsAppService.SendTextMessageAsync(from, "No pending visit request found to process.");
                }
            }
        }

        private async Task ExecuteCommandAsync(string cmd, int targetId, string fromPhone)
        {
            if (cmd is "APPROVE" or "REJECT")
            {
                var appt = await _appointmentRepo.GetByIdAsync(targetId);
                if (appt == null)
                {
                    await _whatsAppService.SendTextMessageAsync(fromPhone, $"Visit request #{targetId} was not found.");
                    return;
                }

                var newStatus = cmd == "APPROVE" ? "Approved" : "Rejected";
                var alreadyApproved = string.Equals(appt.Status, "Approved", StringComparison.OrdinalIgnoreCase);

                if (string.Equals(appt.Status, newStatus, StringComparison.OrdinalIgnoreCase))
                {
                    await _whatsAppService.SendTextMessageAsync(fromPhone, $"Visit #VMS-PASS-{appt.Id:D5} for {appt.VisitorName} is already {newStatus}.");
                    return;
                }

                appt.Status = newStatus;
                await _appointmentRepo.UpdateAsync(appt);

                var host = appt.Employee ?? (appt.EmployeeId.HasValue ? await _employeeRepo.GetByIdAsync(appt.EmployeeId.Value) : null);

                if (cmd == "APPROVE" && !alreadyApproved && host != null)
                {
                    var visitorEmail = ExtractVisitorEmail(appt.Notes);
                    _ = Task.Run(async () =>
                    {
                        try
                        {
                            await _emailService.SendGatePassApprovalEmailAsync(appt, host, visitorEmail);
                        }
                        catch (Exception ex)
                        {
                            _logger.LogError(ex, "Email dispatch failed after WhatsApp approval for {Id}", appt.Id);
                        }
                    });

                    var passSend = await _whatsAppService.SendVisitorPassAsync(appt, host);
                    var replyText = passSend.Success
                        ? $"Approved! Gate Pass (#VMS-PASS-{appt.Id:D5}) for {appt.VisitorName} has been activated and sent on WhatsApp & Email."
                        : $"Approved! Gate Pass (#VMS-PASS-{appt.Id:D5}) for {appt.VisitorName} is active. (WhatsApp visitor pass status: {passSend.Error})";
                    await _whatsAppService.SendTextMessageAsync(fromPhone, replyText);
                }
                else
                {
                    await _whatsAppService.SendTextMessageAsync(fromPhone, $"Rejected: Visit #VMS-PASS-{appt.Id:D5} for {appt.VisitorName} has been declined.");
                }

                _whatsAppService.RecordWebhookLog($"ACTION:{newStatus}", fromPhone, true, $"Appointment #{appt.Id} -> {newStatus}");
            }
            else if (cmd == "EXTEND")
            {
                var updated = await _visitorService.ExtendMeetingAsync(targetId, 30);
                var msg = updated != null
                    ? $"Meeting extended by 30 minutes for {updated.Name} ({updated.BadgeId})."
                    : $"Visitor #{targetId} not found or already checked out.";
                await _whatsAppService.SendTextMessageAsync(fromPhone, msg);
            }
            else if (cmd == "CHECKOUT")
            {
                var updated = await _visitorService.CheckOutAsync(targetId);
                var msg = updated != null
                    ? $"Checked out {updated.Name} ({updated.BadgeId})."
                    : $"Visitor #{targetId} not found or already checked out.";
                await _whatsAppService.SendTextMessageAsync(fromPhone, msg);
            }
        }

        private static string LastTenDigits(string? phone)
        {
            var digits = new string((phone ?? string.Empty).Where(char.IsDigit).ToArray());
            return digits.Length >= 10 ? digits[^10..] : digits;
        }

        private static string? ExtractVisitorEmail(string? notes)
        {
            if (string.IsNullOrWhiteSpace(notes)) return null;
            var match = Regex.Match(notes, @"\[Email:\s*([^\]]+)\]", RegexOptions.IgnoreCase);
            return match.Success ? match.Groups[1].Value.Trim() : null;
        }

        private static bool VerifyMetaSignature(byte[] rawBytes, string? headerValue, string appSecret)
        {
            if (string.IsNullOrWhiteSpace(headerValue) || !headerValue.StartsWith("sha256=", StringComparison.OrdinalIgnoreCase))
                return false;

            var hexProvided = headerValue[7..].Trim();
            using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(appSecret));
            var hash = hmac.ComputeHash(rawBytes);
            var expectedHex = Convert.ToHexString(hash).ToLowerInvariant();
            return CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(expectedHex),
                Encoding.UTF8.GetBytes(hexProvided.ToLowerInvariant()));
        }
    }
}
