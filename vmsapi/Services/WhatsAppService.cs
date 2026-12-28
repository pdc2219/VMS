using System.Collections.Concurrent;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using VMS.API.Models;

namespace VMS.API.Services
{
    public record WhatsAppSendResult(bool Success, string? MessageId = null, string? MediaId = null, string? Error = null);

    public record WhatsAppLogEntry(DateTime TimestampUtc, string Direction, string EventType, string Target, bool Success, string Detail);

    public class WhatsAppMessageTrack
    {
        public string MessageId { get; set; } = string.Empty;
        public string RecipientPhone { get; set; } = string.Empty;
        public string EventType { get; set; } = string.Empty;
        public string Status { get; set; } = "accepted";
        public string? ErrorDetail { get; set; }
        public DateTime SentAtUtc { get; set; } = DateTime.UtcNow;
        public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    }

    public interface IWhatsAppService
    {
        bool IsConfigured();
        string FormatE164Phone(string? rawMobile);
        Task<string?> UploadMediaBytesAsync(byte[] bytes, string mimeType, string fileName);
        Task<string?> UploadBase64MediaAsync(string? base64DataUri);
        Task<WhatsAppSendResult> SendHostApprovalAsync(Appointment appointment, Employee host);
        Task<WhatsAppSendResult> SendVisitorPassAsync(Appointment appointment, Employee host);
        Task<WhatsAppSendResult> SendInviteLinkAsync(VisitorInviteLink invite, Employee host, string shareUrl);
        Task<WhatsAppSendResult> SendTextMessageAsync(string toPhone, string message);
        Task<WhatsAppSendResult> SendTestAsync(string toPhone, string? templateName = null, string? customMessage = null, Appointment? sampleAppointment = null, Employee? sampleHost = null);
        void RecordWebhookLog(string eventType, string from, bool success, string detail);
        void RecordSamplePayload(string rawPayload, bool signatureVerified, string? note = null);
        void UpdateMessageStatus(string? messageId, string status, string? recipientId, string? errorDetail = null, DateTime? statusTimestampUtc = null);
        IReadOnlyList<WhatsAppLogEntry> GetRecentLogs();
        IReadOnlyList<WhatsAppMessageTrack> GetRecentStatuses();
    }

    public class WhatsAppService : IWhatsAppService
    {
        private readonly IConfiguration _config;
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly UrlCryptoService _crypto;
        private readonly ILogger<WhatsAppService> _logger;
        private readonly string _logDir;
        private readonly string _webhookLogPath;
        private readonly string _statusStorePath;

        private static readonly ConcurrentQueue<WhatsAppLogEntry> _logs = new();
        private static readonly ConcurrentDictionary<string, WhatsAppMessageTrack> _messageStatuses = new(StringComparer.OrdinalIgnoreCase);
        private static readonly object _fileLock = new();

        public WhatsAppService(
            IConfiguration config,
            IHttpClientFactory httpClientFactory,
            UrlCryptoService crypto,
            IHostEnvironment env,
            ILogger<WhatsAppService> logger)
        {
            _config = config;
            _httpClientFactory = httpClientFactory;
            _crypto = crypto;
            _logger = logger;
            _logDir = Path.Combine(env.ContentRootPath, "logs");
            _webhookLogPath = Path.Combine(_logDir, "whatsapp-webhook.log");
            _statusStorePath = Path.Combine(_logDir, "whatsapp-statuses.json");
            LoadPersistedStatuses();
        }

        private bool Enabled => _config.GetValue<bool>("WhatsApp:Enabled", false);
        private string GraphApiVersion => (_config["WhatsApp:GraphApiVersion"] ?? "v22.0").Trim();
        private string PhoneNumberId => (_config["WhatsApp:PhoneNumberId"] ?? "").Trim();
        private string AccessToken => (_config["WhatsApp:AccessToken"] ?? "").Trim();
        private string LanguageCode => (_config["WhatsApp:LanguageCode"] ?? "en").Trim();
        private string HostApprovalTemplate => (_config["WhatsApp:HostApprovalTemplate"] ?? "vms_visitor_approval").Trim();
        private string VisitorPassTemplate => (_config["WhatsApp:VisitorPassTemplate"] ?? "vms_visitorpass").Trim();
        private string InviteTemplate => (_config["WhatsApp:InviteTemplate"] ?? "").Trim();
        private string DefaultCountryCode => (_config["WhatsApp:DefaultCountryCode"] ?? "91").Trim().TrimStart('+');

        public bool IsConfigured() =>
            Enabled && !string.IsNullOrWhiteSpace(PhoneNumberId) && !string.IsNullOrWhiteSpace(AccessToken);

        public string FormatE164Phone(string? rawMobile)
        {
            if (string.IsNullOrWhiteSpace(rawMobile)) return string.Empty;
            var digits = new string(rawMobile.Where(char.IsDigit).ToArray());
            if (string.IsNullOrEmpty(digits)) return string.Empty;
            if (digits.StartsWith("0") && digits.Length == 11)
                digits = digits[1..];
            if (digits.Length == 10)
                return $"{DefaultCountryCode}{digits}";
            return digits;
        }

        public void RecordWebhookLog(string eventType, string from, bool success, string detail)
            => AddLog("INBOUND", eventType, from, success, detail);

        public void RecordSamplePayload(string rawPayload, bool signatureVerified, string? note = null)
        {
            var compact = (rawPayload ?? string.Empty).Replace("\r", " ").Replace("\n", " ").Trim();
            var preview = compact.Length > 320 ? compact[..320] + "..." : compact;
            var sigText = signatureVerified ? "sig=OK" : "sig=NONE/SKIP";
            var summary = string.IsNullOrWhiteSpace(note) ? $"{sigText} | {preview}" : $"{sigText} | {note} | {preview}";

            AddLog("INBOUND", "WEBHOOK_PAYLOAD", "Meta", true, summary);
            AppendWebhookFileLine($"[{DateTime.UtcNow:O}] {sigText} | {note ?? "POST"} | RAW={compact}");
        }

        public void UpdateMessageStatus(
            string? messageId,
            string status,
            string? recipientId,
            string? errorDetail = null,
            DateTime? statusTimestampUtc = null)
        {
            var normalizedStatus = string.IsNullOrWhiteSpace(status) ? "unknown" : status.Trim().ToLowerInvariant();
            var updatedAt = statusTimestampUtc ?? DateTime.UtcNow;
            var wamid = (messageId ?? string.Empty).Trim();

            if (!string.IsNullOrEmpty(wamid))
            {
                _messageStatuses.AddOrUpdate(
                    wamid,
                    _ => new WhatsAppMessageTrack
                    {
                        MessageId = wamid,
                        RecipientPhone = recipientId ?? "-",
                        EventType = "WEBHOOK_TRACKED",
                        Status = normalizedStatus,
                        ErrorDetail = errorDetail,
                        SentAtUtc = updatedAt,
                        UpdatedAtUtc = updatedAt
                    },
                    (_, existing) =>
                    {
                        existing.Status = normalizedStatus;
                        if (!string.IsNullOrWhiteSpace(recipientId))
                            existing.RecipientPhone = recipientId;
                        if (!string.IsNullOrWhiteSpace(errorDetail))
                            existing.ErrorDetail = errorDetail;
                        existing.UpdatedAtUtc = updatedAt;
                        return existing;
                    });

                TrimAndPersistStatuses();
            }

            var isFailure = string.Equals(normalizedStatus, "failed", StringComparison.OrdinalIgnoreCase);
            var detail = $"wamid={wamid} -> {normalizedStatus}" + (string.IsNullOrWhiteSpace(errorDetail) ? "" : $" | {errorDetail}");
            AddLog("INBOUND", $"STATUS:{normalizedStatus}", recipientId ?? "-", !isFailure, detail);
        }

        public IReadOnlyList<WhatsAppLogEntry> GetRecentLogs()
            => _logs.Reverse().ToList();

        public IReadOnlyList<WhatsAppMessageTrack> GetRecentStatuses()
            => _messageStatuses.Values
                .OrderByDescending(x => x.UpdatedAtUtc)
                .Take(100)
                .ToList();

        private void AddLog(string direction, string eventType, string target, bool success, string detail)
        {
            var entry = new WhatsAppLogEntry(DateTime.UtcNow, direction, eventType, target, success, detail);
            _logs.Enqueue(entry);
            while (_logs.Count > 100)
                _logs.TryDequeue(out _);

            AppendWebhookFileLine($"[{entry.TimestampUtc:O}] {direction} {eventType} ({target}) ok={success}: {detail}");
        }

        private void AppendWebhookFileLine(string line)
        {
            try
            {
                lock (_fileLock)
                {
                    Directory.CreateDirectory(_logDir);
                    File.AppendAllText(_webhookLogPath, line + Environment.NewLine, Encoding.UTF8);
                }
            }
            catch (Exception ex)
            {
                _logger.LogDebug(ex, "Could not append WhatsApp log line to disk.");
            }
        }

        private void LoadPersistedStatuses()
        {
            try
            {
                if (!File.Exists(_statusStorePath)) return;
                var json = File.ReadAllText(_statusStorePath, Encoding.UTF8);
                var items = JsonSerializer.Deserialize<List<WhatsAppMessageTrack>>(json);
                if (items == null) return;
                foreach (var item in items)
                {
                    if (!string.IsNullOrWhiteSpace(item.MessageId))
                        _messageStatuses[item.MessageId] = item;
                }
            }
            catch { }
        }

        private void TrimAndPersistStatuses()
        {
            try
            {
                var latest = _messageStatuses.Values
                    .OrderByDescending(x => x.UpdatedAtUtc)
                    .Take(200)
                    .ToList();

                if (_messageStatuses.Count > 220)
                {
                    var keep = latest.Select(x => x.MessageId).ToHashSet(StringComparer.OrdinalIgnoreCase);
                    foreach (var key in _messageStatuses.Keys)
                    {
                        if (!keep.Contains(key))
                            _messageStatuses.TryRemove(key, out _);
                    }
                }

                lock (_fileLock)
                {
                    Directory.CreateDirectory(_logDir);
                    File.WriteAllText(_statusStorePath, JsonSerializer.Serialize(latest, new JsonSerializerOptions { WriteIndented = true }), Encoding.UTF8);
                }
            }
            catch { }
        }

        public async Task<string?> UploadBase64MediaAsync(string? base64DataUri)
        {
            if (string.IsNullOrWhiteSpace(base64DataUri) || !IsConfigured()) return null;

            try
            {
                var trimmed = base64DataUri.Trim();
                var mimeType = "image/jpeg";
                var base64Part = trimmed;

                if (trimmed.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
                {
                    var commaIdx = trimmed.IndexOf(',');
                    if (commaIdx > 5)
                    {
                        var meta = trimmed[5..commaIdx];
                        var semiIdx = meta.IndexOf(';');
                        mimeType = semiIdx > 0 ? meta[..semiIdx] : meta;
                        base64Part = trimmed[(commaIdx + 1)..];
                    }
                }

                // Meta Cloud API image media supports JPEG/PNG
                if (!mimeType.Equals("image/png", StringComparison.OrdinalIgnoreCase))
                    mimeType = "image/jpeg";

                var ext = mimeType.EndsWith("png", StringComparison.OrdinalIgnoreCase) ? "png" : "jpg";
                var bytes = Convert.FromBase64String(base64Part);
                if (bytes.Length < 100) return null;

                return await UploadMediaBytesAsync(bytes, mimeType, $"visitor-photo.{ext}");
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to parse base64 image for WhatsApp media upload.");
                return null;
            }
        }

        public async Task<string?> UploadMediaBytesAsync(byte[] bytes, string mimeType, string fileName)
        {
            if (!IsConfigured() || bytes.Length == 0) return null;

            try
            {
                var client = _httpClientFactory.CreateClient("MetaWhatsApp");
                var url = $"https://graph.facebook.com/{GraphApiVersion}/{PhoneNumberId}/media";

                using var form = new MultipartFormDataContent();
                form.Add(new StringContent("whatsapp"), "messaging_product");
                form.Add(new StringContent(mimeType), "type");

                var fileContent = new ByteArrayContent(bytes);
                fileContent.Headers.ContentType = new MediaTypeHeaderValue(mimeType);
                form.Add(fileContent, "file", fileName);

                using var req = new HttpRequestMessage(HttpMethod.Post, url) { Content = form };
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", AccessToken);

                using var resp = await client.SendAsync(req);
                var body = await resp.Content.ReadAsStringAsync();

                if (!resp.IsSuccessStatusCode)
                {
                    _logger.LogWarning("WhatsApp Media Upload failed ({Status}): {Body}", (int)resp.StatusCode, body);
                    AddLog("OUTBOUND", "MEDIA_UPLOAD", fileName, false, $"HTTP {(int)resp.StatusCode}: {body}");
                    return null;
                }

                using var doc = JsonDocument.Parse(body);
                var mediaId = doc.RootElement.TryGetProperty("id", out var idEl) ? idEl.GetString() : null;
                AddLog("OUTBOUND", "MEDIA_UPLOAD", fileName, !string.IsNullOrEmpty(mediaId), $"Media ID: {mediaId}");
                return mediaId;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error uploading media to WhatsApp Cloud API.");
                AddLog("OUTBOUND", "MEDIA_UPLOAD", fileName, false, ex.Message);
                return null;
            }
        }

        public async Task<WhatsAppSendResult> SendHostApprovalAsync(Appointment appointment, Employee host)
        {
            if (!IsConfigured())
                return new WhatsAppSendResult(false, Error: "WhatsApp Cloud API is disabled or missing AccessToken.");

            var toPhone = FormatE164Phone(host.Mobile);
            if (string.IsNullOrEmpty(toPhone))
                return new WhatsAppSendResult(false, Error: $"Host {host.Name} does not have a valid mobile number.");

            if (string.IsNullOrWhiteSpace(HostApprovalTemplate))
                return new WhatsAppSendResult(false, Error: "HostApprovalTemplate is not configured.");

            // Dynamic header image: prefer visitor selfie; fallback to rendered Gate Pass request card PNG
            string? mediaId = await UploadBase64MediaAsync(appointment.PhotoBase64);
            if (string.IsNullOrEmpty(mediaId))
            {
                var cardPng = PassImageRenderer.RenderAppointmentPassPng(appointment, host);
                mediaId = await UploadMediaBytesAsync(cardPng, "image/png", $"approval-{appointment.Id}.png");
            }

            var headerParam = !string.IsNullOrEmpty(mediaId)
                ? (object)new { type = "image", image = new { id = mediaId } }
                : new { type = "image", image = new { link = GetFallbackPublicLogoUrl() } };

            var scheduledIst = FormatIst(appointment.ScheduledAt);
            var companyOrCat = !string.IsNullOrWhiteSpace(appointment.VisitorCompany)
                ? appointment.VisitorCompany
                : (string.Equals(appointment.VisitorCategory, "Internal", StringComparison.OrdinalIgnoreCase)
                    ? "Fujifilm Overseas Visitor"
                    : "External Visitor");

            var components = new List<object>
            {
                new { type = "header", parameters = new[] { headerParam } },
                new
                {
                    type = "body",
                    parameters = new object[]
                    {
                        new { type = "text", text = host.Name },
                        new { type = "text", text = appointment.VisitorName },
                        new { type = "text", text = companyOrCat },
                        new { type = "text", text = string.IsNullOrWhiteSpace(appointment.Purpose) ? "Business Meeting" : appointment.Purpose },
                        new { type = "text", text = scheduledIst }
                    }
                },
                new
                {
                    type = "button",
                    sub_type = "quick_reply",
                    index = "0",
                    parameters = new[] { new { type = "payload", payload = $"APPROVE_VMS-{appointment.Id}" } }
                },
                new
                {
                    type = "button",
                    sub_type = "quick_reply",
                    index = "1",
                    parameters = new[] { new { type = "payload", payload = $"REJECT_VMS-{appointment.Id}" } }
                }
            };

            var res = await SendTemplateInternalAsync(toPhone, HostApprovalTemplate, LanguageCode, components, $"HOST_APPROVAL #{appointment.Id}");
            return res with { MediaId = mediaId };
        }

        public async Task<WhatsAppSendResult> SendVisitorPassAsync(Appointment appointment, Employee host)
        {
            if (!IsConfigured())
                return new WhatsAppSendResult(false, Error: "WhatsApp Cloud API is disabled or missing AccessToken.");

            var toPhone = FormatE164Phone(appointment.VisitorMobile);
            if (string.IsNullOrEmpty(toPhone))
                return new WhatsAppSendResult(false, Error: $"Visitor {appointment.VisitorName} does not have a valid mobile number.");

            if (string.IsNullOrWhiteSpace(VisitorPassTemplate))
                return new WhatsAppSendResult(false, Error: "VisitorPassTemplate is not configured.");

            // Render Gate Pass PNG and upload via Meta Media API (and fallback to public HTTPS URL)
            var passPng = PassImageRenderer.RenderAppointmentPassPng(appointment, host);
            var mediaId = await UploadMediaBytesAsync(passPng, "image/png", $"gatepass-{appointment.Id}.png");

            var passCode = _crypto.EncryptPassLink(appointment.Id, appointment.VisitorMobile);
            var appBaseUrl = (_config["App:BaseUrl"] ?? "https://vms.mtoria.in").TrimEnd('/');
            var apiBaseUrl = (_config["App:ApiUrl"] ?? "https://vmsapi.mtoria.in").TrimEnd('/');
            var passUrl = $"{appBaseUrl}/pass/{passCode}";
            var publicImageUrl = $"{apiBaseUrl}/api/whatsapp/pass-image/{passCode}";

            var headerParam = !string.IsNullOrEmpty(mediaId)
                ? (object)new { type = "image", image = new { id = mediaId } }
                : new { type = "image", image = new { link = publicImageUrl } };

            var scheduledIst = FormatIst(appointment.ScheduledAt);
            var components = new List<object>
            {
                new { type = "header", parameters = new[] { headerParam } },
                new
                {
                    type = "body",
                    parameters = new object[]
                    {
                        new { type = "text", text = appointment.VisitorName },
                        new { type = "text", text = host.Name },
                        new { type = "text", text = scheduledIst },
                        new { type = "text", text = passUrl }
                    }
                }
            };

            var res = await SendTemplateInternalAsync(toPhone, VisitorPassTemplate, LanguageCode, components, $"VISITOR_PASS #{appointment.Id}");
            return res with { MediaId = mediaId };
        }

        public async Task<WhatsAppSendResult> SendInviteLinkAsync(VisitorInviteLink invite, Employee host, string shareUrl)
        {
            if (!IsConfigured() || string.IsNullOrWhiteSpace(InviteTemplate))
                return new WhatsAppSendResult(false, Error: "Invite WhatsApp template is not configured.");

            var toPhone = FormatE164Phone(invite.VisitorMobile);
            if (string.IsNullOrEmpty(toPhone))
                return new WhatsAppSendResult(false, Error: "Visitor mobile number not provided.");

            var components = new List<object>
            {
                new
                {
                    type = "body",
                    parameters = new object[]
                    {
                        new { type = "text", text = invite.VisitorName },
                        new { type = "text", text = host.Name },
                        new { type = "text", text = shareUrl }
                    }
                }
            };

            return await SendTemplateInternalAsync(toPhone, InviteTemplate, LanguageCode, components, $"INVITE_LINK #{invite.Id}");
        }

        public async Task<WhatsAppSendResult> SendTextMessageAsync(string toPhone, string message)
        {
            if (!IsConfigured())
                return new WhatsAppSendResult(false, Error: "WhatsApp Cloud API is disabled or missing AccessToken.");

            var formatted = FormatE164Phone(toPhone);
            if (string.IsNullOrEmpty(formatted))
                return new WhatsAppSendResult(false, Error: "Invalid recipient phone number.");

            var payload = new
            {
                messaging_product = "whatsapp",
                recipient_type = "individual",
                to = formatted,
                type = "text",
                text = new { preview_url = true, body = message }
            };

            return await PostMessagePayloadAsync(payload, "TEXT", formatted);
        }

        public async Task<WhatsAppSendResult> SendTestAsync(
            string toPhone,
            string? templateName = null,
            string? customMessage = null,
            Appointment? sampleAppointment = null,
            Employee? sampleHost = null)
        {
            if (!IsConfigured())
                return new WhatsAppSendResult(false, Error: "WhatsApp Cloud API is disabled or missing AccessToken. Enable & Save AccessToken first.");

            var formatted = FormatE164Phone(toPhone);
            if (string.IsNullOrEmpty(formatted))
                return new WhatsAppSendResult(false, Error: "Invalid 10-digit or E.164 mobile number.");

            var tpl = templateName?.Trim();
            if (!string.IsNullOrWhiteSpace(tpl))
            {
                if (tpl.Equals(HostApprovalTemplate, StringComparison.OrdinalIgnoreCase))
                {
                    var host = sampleHost ?? new Employee { Id = 1, Name = "Host Staff", Mobile = formatted };
                    host.Mobile = formatted;
                    var appt = sampleAppointment ?? new Appointment
                    {
                        Id = 999,
                        VisitorName = "Test Visitor",
                        VisitorMobile = formatted,
                        VisitorCompany = "Test Corp",
                        Purpose = "Business Meeting",
                        VisitorCategory = "External",
                        ScheduledAt = DateTime.UtcNow.AddMinutes(30),
                        Status = "pending"
                    };
                    return await SendHostApprovalAsync(appt, host);
                }

                if (tpl.Equals(VisitorPassTemplate, StringComparison.OrdinalIgnoreCase))
                {
                    var host = sampleHost ?? new Employee { Id = 1, Name = "Host Staff" };
                    var appt = sampleAppointment ?? new Appointment
                    {
                        Id = 999,
                        VisitorName = "Test Visitor",
                        VisitorMobile = formatted,
                        VisitorCompany = "Test Corp",
                        Purpose = "Business Meeting",
                        VisitorCategory = "External",
                        ScheduledAt = DateTime.UtcNow.AddMinutes(30),
                        Status = "Approved"
                    };
                    appt.VisitorMobile = formatted;
                    return await SendVisitorPassAsync(appt, host);
                }

                // Meta default sandbox template hello_world uses en_US
                var lang = tpl.Equals("hello_world", StringComparison.OrdinalIgnoreCase) ? "en_US" : LanguageCode;
                return await SendTemplateInternalAsync(formatted, tpl, lang, Array.Empty<object>(), $"TEST_TEMPLATE ({tpl})");
            }

            var text = string.IsNullOrWhiteSpace(customMessage)
                ? "VMS WhatsApp Cloud API test message connected successfully!"
                : customMessage.Trim();
            return await SendTextMessageAsync(formatted, text);
        }

        private async Task<WhatsAppSendResult> SendTemplateInternalAsync(
            string toPhone,
            string templateName,
            string languageCode,
            IEnumerable<object> components,
            string logEvent)
        {
            var payload = new
            {
                messaging_product = "whatsapp",
                recipient_type = "individual",
                to = toPhone,
                type = "template",
                template = new
                {
                    name = templateName,
                    language = new { code = languageCode },
                    components = components.ToArray()
                }
            };

            return await PostMessagePayloadAsync(payload, logEvent, toPhone);
        }

        private async Task<WhatsAppSendResult> PostMessagePayloadAsync(object payload, string eventType, string toPhone)
        {
            try
            {
                var client = _httpClientFactory.CreateClient("MetaWhatsApp");
                var url = $"https://graph.facebook.com/{GraphApiVersion}/{PhoneNumberId}/messages";

                var json = JsonSerializer.Serialize(payload);
                using var req = new HttpRequestMessage(HttpMethod.Post, url)
                {
                    Content = new StringContent(json, Encoding.UTF8, "application/json")
                };
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", AccessToken);

                using var resp = await client.SendAsync(req);
                var body = await resp.Content.ReadAsStringAsync();

                if (!resp.IsSuccessStatusCode)
                {
                    _logger.LogWarning("WhatsApp send ({Event}) failed ({Status}): {Body}", eventType, (int)resp.StatusCode, body);
                    AddLog("OUTBOUND", eventType, toPhone, false, $"HTTP {(int)resp.StatusCode}: {body}");
                    return new WhatsAppSendResult(false, Error: body);
                }

                string? messageId = null;
                try
                {
                    using var doc = JsonDocument.Parse(body);
                    if (doc.RootElement.TryGetProperty("messages", out var msgs) && msgs.GetArrayLength() > 0)
                    {
                        messageId = msgs[0].TryGetProperty("id", out var idEl) ? idEl.GetString() : null;
                    }
                }
                catch { }

                if (!string.IsNullOrEmpty(messageId))
                {
                    _messageStatuses[messageId] = new WhatsAppMessageTrack
                    {
                        MessageId = messageId,
                        RecipientPhone = toPhone,
                        EventType = eventType,
                        Status = "accepted",
                        SentAtUtc = DateTime.UtcNow,
                        UpdatedAtUtc = DateTime.UtcNow
                    };
                    TrimAndPersistStatuses();
                }

                AddLog("OUTBOUND", eventType, toPhone, true, $"Message ID: {messageId ?? "sent"}");
                return new WhatsAppSendResult(true, MessageId: messageId);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "WhatsApp Cloud API request exception for {Event}", eventType);
                AddLog("OUTBOUND", eventType, toPhone, false, ex.Message);
                return new WhatsAppSendResult(false, Error: ex.Message);
            }
        }

        private string GetFallbackPublicLogoUrl()
        {
            var baseUrl = (_config["App:BaseUrl"] ?? "https://vms.mtoria.in").TrimEnd('/');
            return $"{baseUrl}/fujifilm-logo.png";
        }

        private static string FormatIst(DateTime dt)
        {
            var ist = TimeZoneInfo.ConvertTimeFromUtc(
                IstClock.AsUtc(dt),
                TimeZoneInfo.CreateCustomTimeZone("IST", TimeSpan.FromMinutes(330), "IST", "IST"));
            return ist.ToString("dd MMM yyyy, hh:mm tt");
        }
    }
}
