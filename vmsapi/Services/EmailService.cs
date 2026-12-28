using System.Net;
using System.Net.Mail;
using System.Net.Mime;
using System.Text;
using System.Text.RegularExpressions;
using VMS.API.Models;

namespace VMS.API.Services
{
    public class EmailService : IEmailService
    {
        private readonly IConfiguration _config;
        private readonly ILogger<EmailService> _logger;
        private readonly UrlCryptoService _crypto;

        public EmailService(IConfiguration config, ILogger<EmailService> logger, UrlCryptoService crypto)
        {
            _config = config;
            _logger = logger;
            _crypto = crypto;
        }

        public async Task<bool> SendEmailAsync(string toEmail, string subject, string htmlBody, string? toName = null, string? icsCalendarContent = null)
        {
            if (string.IsNullOrWhiteSpace(toEmail))
            {
                _logger.LogWarning("Email sending skipped: Recipient email is empty.");
                return false;
            }

            var enabled = _config.GetValue<bool>("MailRelay:Enabled", true);
            if (!enabled)
            {
                _logger.LogInformation("MailRelay is disabled in configuration. Email to {To} not sent.", toEmail);
                return false;
            }

            var host = _config["MailRelay:Host"] ?? "smtp.gmail.com";
            var port = _config.GetValue<int>("MailRelay:Port", 587);
            var enableSsl = _config.GetValue<bool>("MailRelay:EnableSsl", true);
            var senderEmail = _config["MailRelay:SenderEmail"] ?? "skeltaprocess@gmail.com";
            var senderName = _config["MailRelay:SenderName"] ?? "Visitor Management System";
            var username = _config["MailRelay:Username"];
            var password = _config["MailRelay:Password"];

            try
            {
                using var message = new MailMessage
                {
                    From = new MailAddress(senderEmail, senderName, Encoding.UTF8),
                    Subject = subject,
                    SubjectEncoding = Encoding.UTF8,
                    BodyEncoding = Encoding.UTF8,
                    IsBodyHtml = true
                };

                // Add recipient
                if (!string.IsNullOrWhiteSpace(toName))
                    message.To.Add(new MailAddress(toEmail.Trim(), toName.Trim(), Encoding.UTF8));
                else
                    message.To.Add(new MailAddress(toEmail.Trim()));

                // Set Reply-To
                message.ReplyToList.Add(new MailAddress(senderEmail, senderName, Encoding.UTF8));

                // ── DELIVERABILITY & ANTI-SPAM HEADERS ──────────────────────────────────────
                // 1. Tell mail servers this is an automated transactional message (prevents spam categorization)
                //    Note: When sending an .ics calendar invite, omit bulk/auto-submitted headers so Exchange/Teams
                //    processes the meeting invitation onto the host's calendar.
                if (string.IsNullOrWhiteSpace(icsCalendarContent))
                {
                    message.Headers.Add("Auto-Submitted", "auto-generated");
                    message.Headers.Add("Precedence", "bulk");
                }
                else
                {
                    message.Headers.Add("Content-Class", "urn:content-classes:calendarmessage");
                }
                message.Headers.Add("X-Auto-Response-Suppress", "All");
                message.Headers.Add("X-Mailer", "VMS-Notification-Engine/2.0");

                // 2. Generate clean plain-text alternative (CRITICAL for SpamAssassin & Outlook Junk filter)
                var plainText = HtmlToPlainText(htmlBody);
                var plainTextView = AlternateView.CreateAlternateViewFromString(plainText, Encoding.UTF8, "text/plain");
                var htmlView = AlternateView.CreateAlternateViewFromString(htmlBody, Encoding.UTF8, "text/html");

                message.AlternateViews.Add(plainTextView);
                message.AlternateViews.Add(htmlView);

                // 3. Optional iCalendar (.ics) invite for Outlook / Microsoft Teams Calendar
                if (!string.IsNullOrWhiteSpace(icsCalendarContent))
                {
                    var calendarView = AlternateView.CreateAlternateViewFromString(icsCalendarContent, Encoding.UTF8, "text/calendar");
                    calendarView.ContentType.Parameters.Add("method", "REQUEST");
                    calendarView.TransferEncoding = TransferEncoding.QuotedPrintable;
                    message.AlternateViews.Add(calendarView);
                }

                using var client = new SmtpClient(host, port)
                {
                    EnableSsl = enableSsl,
                    DeliveryMethod = SmtpDeliveryMethod.Network,
                    Timeout = 15000
                };

                if (!string.IsNullOrWhiteSpace(username) && !string.IsNullOrWhiteSpace(password))
                {
                    client.UseDefaultCredentials = false;
                    var cleanPassword = password.Trim().Replace(" ", "");
                    client.Credentials = new NetworkCredential(username.Trim(), cleanPassword);
                }
                else
                {
                    client.UseDefaultCredentials = true;
                }

                _logger.LogInformation("Sending email via SMTP {Host}:{Port} (SSL: {Ssl}) to {To} with subject '{Subject}'",
                    host, port, enableSsl, toEmail, subject);

                await client.SendMailAsync(message);
                _logger.LogInformation("Email successfully sent to {To} via SMTP.", toEmail);
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to send email via SMTP to {To}. Host: {Host}:{Port}", toEmail, host, port);
                return false;
            }
        }

        /// <summary>
        /// Converts HTML email body into clean plain-text to satisfy RFC multipart/alternative requirements
        /// and prevent SpamAssassin MIME_HTML_ONLY spam penalties.
        /// </summary>
        private static string HtmlToPlainText(string html)
        {
            if (string.IsNullOrWhiteSpace(html)) return string.Empty;
            try
            {
                var text = Regex.Replace(html, @"<(br|p|\/p|tr|\/tr|h[1-6]|\/h[1-6])[^>]*>", "\n", RegexOptions.IgnoreCase);
                text = Regex.Replace(text, @"<[^>]*>", " ", RegexOptions.IgnoreCase);
                text = WebUtility.HtmlDecode(text);
                text = Regex.Replace(text, @"[ \t]+", " ");
                text = Regex.Replace(text, @"\n{3,}", "\n\n");
                return text.Trim();
            }
            catch
            {
                return "Visit request notification. Please open the HTML version or log in to the portal.";
            }
        }

        private static DateTime ToUtcAppointmentTime(DateTime dt)
        {
            return dt.Kind switch
            {
                DateTimeKind.Utc => dt,
                DateTimeKind.Local => dt.ToUniversalTime(),
                _ => DateTime.SpecifyKind(dt, DateTimeKind.Utc)
            };
        }

        private static string FormatScheduledTimeIst(DateTime scheduledAt)
        {
            var utc = ToUtcAppointmentTime(scheduledAt);
            DateTime ist;
            try
            {
                var istZone = TimeZoneInfo.FindSystemTimeZoneById("India Standard Time");
                ist = TimeZoneInfo.ConvertTimeFromUtc(utc, istZone);
            }
            catch
            {
                try
                {
                    var istZone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata");
                    ist = TimeZoneInfo.ConvertTimeFromUtc(utc, istZone);
                }
                catch
                {
                    ist = utc.AddHours(5).AddMinutes(30);
                }
            }
            return $"{ist:dd MMM yyyy, hh:mm tt} (IST)";
        }

        private static string StripEmailTag(string? notes)
        {
            if (string.IsNullOrWhiteSpace(notes)) return string.Empty;
            return Regex.Replace(notes, @"\[Email:\s*[^\]]+\]", "", RegexOptions.IgnoreCase).Trim();
        }

        private static string EscapeIcsText(string? value)
        {
            if (string.IsNullOrWhiteSpace(value)) return string.Empty;
            return value
                .Replace("\\", "\\\\")
                .Replace("\r\n", "\\n")
                .Replace("\n", "\\n")
                .Replace("\r", "\\n")
                .Replace(";", "\\;")
                .Replace(",", "\\,");
        }

        private static string EscapeIcsParam(string? value)
        {
            if (string.IsNullOrWhiteSpace(value)) return string.Empty;
            return value.Replace("\"", "").Replace("\r", " ").Replace("\n", " ").Trim();
        }

        private string BuildAppointmentIcs(Appointment appointment, Employee host, string? visitorEmail, string passId, string passUrl)
        {
            var senderEmail = (_config["MailRelay:SenderEmail"] ?? "skeltaprocess@gmail.com").Trim();
            var senderName = _config["MailRelay:SenderName"] ?? "Visitor Management System";
            var durationMinutes = _config.GetValue<int>("Calendar:DefaultDurationMinutes", 30);
            if (durationMinutes <= 0) durationMinutes = 30;
            var location = _config["Calendar:Location"] ?? "Fujifilm India Pvt. Ltd. (Reception / Office)";

            var startUtc = ToUtcAppointmentTime(appointment.ScheduledAt);
            var endUtc = startUtc.AddMinutes(durationMinutes);
            var nowUtc = DateTime.UtcNow;

            var companySuffix = string.IsNullOrWhiteSpace(appointment.VisitorCompany) ? "" : $" ({appointment.VisitorCompany.Trim()})";
            var summary = $"Visitor Meeting: {appointment.VisitorName}{companySuffix}";
            var cleanNotes = StripEmailTag(appointment.Notes);

            var descLines = new List<string>
            {
                $"Official Visitor Meeting ({passId})",
                $"Visitor: {appointment.VisitorName}",
                $"Mobile: {appointment.VisitorMobile ?? "N/A"}",
                $"Company: {(string.IsNullOrWhiteSpace(appointment.VisitorCompany) ? "N/A" : appointment.VisitorCompany)}",
                $"Purpose: {(string.IsNullOrWhiteSpace(appointment.Purpose) ? "Business Meeting" : appointment.Purpose)}",
                $"Host: {host.Name} ({host.Department ?? "Staff"})"
            };
            if (!string.IsNullOrWhiteSpace(cleanNotes))
            {
                descLines.Add($"Notes: {cleanNotes}");
            }
            descLines.Add($"Digital Gate Pass: {passUrl}");
            var description = string.Join("\n", descLines);

            var sb = new StringBuilder();
            sb.Append("BEGIN:VCALENDAR\r\n");
            sb.Append("PRODID:-//Fujifilm VMS//Visitor Management System//EN\r\n");
            sb.Append("VERSION:2.0\r\n");
            sb.Append("CALSCALE:GREGORIAN\r\n");
            sb.Append("METHOD:REQUEST\r\n");
            sb.Append("BEGIN:VEVENT\r\n");
            sb.Append($"UID:vms-appointment-{appointment.Id}@vms.mtoria.in\r\n");
            sb.Append("SEQUENCE:0\r\n");
            sb.Append($"DTSTAMP:{nowUtc:yyyyMMddTHHmmssZ}\r\n");
            sb.Append($"DTSTART:{startUtc:yyyyMMddTHHmmssZ}\r\n");
            sb.Append($"DTEND:{endUtc:yyyyMMddTHHmmssZ}\r\n");
            sb.Append($"SUMMARY:{EscapeIcsText(summary)}\r\n");
            sb.Append($"LOCATION:{EscapeIcsText(location)}\r\n");
            sb.Append($"DESCRIPTION:{EscapeIcsText(description)}\r\n");
            sb.Append($"ORGANIZER;CN=\"{EscapeIcsParam(senderName)}\":mailto:{senderEmail}\r\n");

            if (!string.IsNullOrWhiteSpace(host.Email))
            {
                sb.Append($"ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=FALSE;CN=\"{EscapeIcsParam(host.Name)}\":mailto:{host.Email.Trim()}\r\n");
            }
            if (!string.IsNullOrWhiteSpace(visitorEmail))
            {
                sb.Append($"ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=OPT-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=FALSE;CN=\"{EscapeIcsParam(appointment.VisitorName)}\":mailto:{visitorEmail.Trim()}\r\n");
            }

            sb.Append("STATUS:CONFIRMED\r\n");
            sb.Append("TRANSP:OPAQUE\r\n");
            sb.Append("PRIORITY:5\r\n");
            sb.Append("CLASS:PUBLIC\r\n");
            sb.Append("BEGIN:VALARM\r\n");
            sb.Append("TRIGGER:-PT15M\r\n");
            sb.Append("ACTION:DISPLAY\r\n");
            sb.Append($"DESCRIPTION:{EscapeIcsText($"Visitor {appointment.VisitorName} arriving in 15 minutes")}\r\n");
            sb.Append("END:VALARM\r\n");
            sb.Append("END:VEVENT\r\n");
            sb.Append("END:VCALENDAR\r\n");

            return sb.ToString();
        }

        // ── 1. REGISTRATION / VISIT REQUEST NOTIFICATIONS ──
        public async Task<bool> SendAppointmentRequestToHostAsync(Appointment appointment, Employee host)
        {
            if (string.IsNullOrWhiteSpace(host.Email))
            {
                _logger.LogInformation("Host employee '{HostName}' has no email. Skipping visit request notification.", host.Name);
                return false;
            }

            var appBaseUrl = _config["App:BaseUrl"] ?? "https://vms.mtoria.in";
            var logoUrl = $"{appBaseUrl.TrimEnd('/')}/logo.jpg";
            var approveUrl = $"{appBaseUrl.TrimEnd('/')}/qa/{_crypto.EncryptQuickApprove(appointment.Id, "approve")}";
            var rejectUrl = $"{appBaseUrl.TrimEnd('/')}/qa/{_crypto.EncryptQuickApprove(appointment.Id, "reject")}";
            var portalUrl = $"{appBaseUrl.TrimEnd('/')}/employee/portal";
            var scheduledIst = FormatScheduledTimeIst(appointment.ScheduledAt);
            var isInternal = string.Equals(appointment.VisitorCategory, "Internal", StringComparison.OrdinalIgnoreCase);
            var tripRow = (isInternal && (appointment.TripFromDate.HasValue || appointment.TripToDate.HasValue || !string.IsNullOrWhiteSpace(appointment.TripTiming)))
                ? $"<tr><td style='padding:5px 0;color:#64748b;font-weight:600;'>Trip Period:</td><td style='color:#4338ca;font-weight:700;'>{(appointment.TripFromDate.HasValue ? appointment.TripFromDate.Value.ToString("dd MMM yyyy") : "")}{(appointment.TripToDate.HasValue ? " to " + appointment.TripToDate.Value.ToString("dd MMM yyyy") : "")}{(string.IsNullOrWhiteSpace(appointment.TripTiming) ? "" : " (" + WebUtility.HtmlEncode(appointment.TripTiming) + ")")}</td></tr>"
                : "";
            var categoryLabel = isInternal ? "Fujifilm Overseas Visitor" : "External Visitor";
            var subject = $"[{(isInternal ? "Fujifilm Overseas" : "External")}] Visit Request: {appointment.VisitorName} to meet {host.Name}";

            var html = $@"
<!DOCTYPE html>
<html>
<head><meta charset='utf-8'></head>
<body style='margin:0;padding:20px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;'>
  <div style='max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 4px 14px rgba(0,0,0,0.06);'>
    <div style='background:linear-gradient(135deg,#1e293b,#0f172a);padding:22px;text-align:center;'>
      <img src='{logoUrl}' alt='Logo' style='width:46px;height:46px;border-radius:10px;object-fit:cover;margin:0 auto 10px;display:block;border:2px solid rgba(255,255,255,0.25);background:#ffffff;' />
      <h2 style='margin:0;color:#ffffff;font-size:19px;font-weight:800;'>Visitor Management System</h2>
      <p style='margin:5px 0 0;color:#cbd5e1;font-size:13px;'>Visit Request Awaiting Your Approval</p>
    </div>
    <div style='padding:24px;'>
      <p style='margin-top:0;font-size:15px;color:#1e293b;'>Hello <strong>{host.Name}</strong>,</p>
      <p style='font-size:14px;color:#475569;line-height:1.5;'>
        A visitor has submitted a self check-in / visit request to meet you. <strong>Their Gate Pass will not be generated until you approve this request.</strong>
      </p>

      <div style='background:#f1f5f9;border-left:4px solid #f59e0b;padding:16px;border-radius:6px;margin:20px 0;'>
        <table style='width:100%;border-collapse:collapse;font-size:13px;'>
          <tr><td style='padding:5px 0;width:130px;color:#64748b;font-weight:600;'>Visitor Name:</td><td style='color:#1e293b;font-weight:600;'>{appointment.VisitorName}</td></tr>
          <tr><td style='padding:5px 0;color:#64748b;font-weight:600;'>Category:</td><td><span style='background:{(isInternal ? "#eef2ff" : "#eff6ff")};color:{(isInternal ? "#4338ca" : "#1d4ed8")};padding:2px 8px;border-radius:4px;font-weight:700;'>{categoryLabel}</span></td></tr>
          <tr><td style='padding:5px 0;color:#64748b;font-weight:600;'>Mobile:</td><td style='color:#1e293b;'>{appointment.VisitorMobile}</td></tr>
          <tr><td style='padding:5px 0;color:#64748b;font-weight:600;'>Company:</td><td style='color:#1e293b;'>{(string.IsNullOrWhiteSpace(appointment.VisitorCompany) ? "N/A" : appointment.VisitorCompany)}</td></tr>
          <tr><td style='padding:5px 0;color:#64748b;font-weight:600;'>Purpose:</td><td style='color:#1e293b;'>{appointment.Purpose ?? "Business Meeting"}</td></tr>
          <tr><td style='padding:5px 0;color:#64748b;font-weight:600;'>Scheduled Time:</td><td style='color:#1e293b;'>{scheduledIst}</td></tr>
          {tripRow}
          <tr><td style='padding:5px 0;color:#64748b;font-weight:600;'>Status:</td><td><span style='background:#fef3c7;color:#b45309;padding:2px 8px;border-radius:4px;font-weight:700;'>PENDING APPROVAL</span></td></tr>
        </table>
      </div>

      <div style='background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:20px;text-align:center;margin:24px 0;'>
        <p style='margin:0 0 14px;font-size:14px;font-weight:700;color:#0f172a;'>
          Host Action: Please approve or decline this visit request
        </p>
        <div style='display:inline-block;margin-bottom:8px;'>
          <a href='{approveUrl}' style='display:inline-block;background:#059669;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:6px;font-weight:bold;font-size:14px;box-shadow:0 2px 6px rgba(5,150,105,0.3);margin-right:10px;'>
            ✅ Approve Visit (1-Click)
          </a>
          <a href='{rejectUrl}' style='display:inline-block;background:#dc2626;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:bold;font-size:14px;'>
            ❌ Decline
          </a>
        </div>
        <p style='margin:12px 0 0;font-size:12px;color:#64748b;'>
          No login required. Tapping approve will activate the visitor's QR Gate Pass immediately and send a Teams/Outlook calendar invite.
        </p>
      </div>

      <div style='text-align:center;margin:15px 0 0;'>
        <a href='{portalUrl}' style='color:#2563eb;font-size:13px;text-decoration:underline;'>Or open Employee Portal</a>
      </div>
    </div>
  </div>
</body>
</html>";

            return await SendEmailAsync(host.Email, subject, html, host.Name);
        }

        public async Task<bool> SendAppointmentConfirmationToVisitorAsync(Appointment appointment, string visitorEmail)
        {
            if (string.IsNullOrWhiteSpace(visitorEmail)) return false;

            var appBaseUrl = _config["App:BaseUrl"] ?? "https://vms.mtoria.in";
            var logoUrl = $"{appBaseUrl.TrimEnd('/')}/logo.jpg";
            var statusUrl = $"{appBaseUrl.TrimEnd('/')}/pass/{_crypto.EncryptPassLink(appointment.Id, appointment.VisitorMobile)}";
            var subject = $"Visit Request Registered: Meeting with {appointment.Employee?.Name ?? "Host"}";

            var html = $@"
<!DOCTYPE html>
<html>
<head><meta charset='utf-8'></head>
<body style='margin:0;padding:20px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;'>
  <div style='max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 4px 14px rgba(0,0,0,0.06);'>
    <div style='background:linear-gradient(135deg,#0f172a,#1e293b);padding:22px;text-align:center;'>
      <img src='{logoUrl}' alt='Logo' style='width:46px;height:46px;border-radius:10px;object-fit:cover;margin:0 auto 10px;display:block;border:2px solid rgba(255,255,255,0.25);background:#ffffff;' />
      <h2 style='margin:0;color:#ffffff;font-size:18px;font-weight:800;'>Visitor Management System</h2>
      <p style='margin:4px 0 0;color:#94a3b8;font-size:12px;'>Visit Registration Confirmation</p>
    </div>
    <div style='padding:24px;'>
      <p style='margin-top:0;font-size:14px;color:#1e293b;'>Hello <strong>{appointment.VisitorName}</strong>,</p>
      <p style='font-size:14px;color:#475569;line-height:1.5;'>
        Your visit request to meet <strong>{appointment.Employee?.Name ?? "Host"}</strong> has been registered successfully.
      </p>

      <div style='background:#fefce8;border:1px solid #fef08a;border-radius:6px;padding:14px;margin:18px 0;'>
        <p style='margin:0 0 6px;color:#854d0e;font-weight:700;font-size:13px;'>⚠️ Current Status: Pending Host Approval</p>
        <p style='margin:0;color:#a16207;font-size:12px;'>
          Your host has been notified. As soon as your request is approved, your official <strong>Digital Gate Pass</strong> with QR code will be generated and emailed to you.
        </p>
      </div>

      <div style='text-align:center;margin:20px 0;'>
        <a href='{statusUrl}' style='display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 24px;border-radius:6px;font-weight:bold;font-size:13px;'>Check Approval Status</a>
      </div>
    </div>
  </div>
</body>
</html>";

            return await SendEmailAsync(visitorEmail, subject, html, appointment.VisitorName);
        }

        public async Task<bool> SendVisitorShareInviteEmailAsync(VisitorInviteLink invite, Employee host, string shareUrl)
        {
            if (string.IsNullOrWhiteSpace(invite.VisitorEmail)) return false;

            var appBaseUrl = _config["App:BaseUrl"] ?? "https://vms.mtoria.in";
            var logoUrl = $"{appBaseUrl.TrimEnd('/')}/logo.jpg";
            var expiresIst = FormatScheduledTimeIst(invite.ExpiresAt);
            var safeVisitorName = WebUtility.HtmlEncode(invite.VisitorName);
            var safeHostName = WebUtility.HtmlEncode(host.Name);
            var safeDept = WebUtility.HtmlEncode(host.Department ?? "Staff");
            var branchLabel = invite.BranchName ?? host.BranchName ?? "HO Common";
            var safeBranch = WebUtility.HtmlEncode(branchLabel);
            var isInternal = string.Equals(invite.VisitorCategory, "Internal", StringComparison.OrdinalIgnoreCase);
            var inviteMinutes = Math.Max(1, (int)Math.Round((invite.ExpiresAt - invite.CreatedAt).TotalMinutes));
            var otpMinutes = Math.Max(1, _config.GetValue<int?>("LinkExpiry:OtpExpiryMinutes") ?? 3);
            var inviteTitle = isInternal ? "Fujifilm Overseas Visitor Invitation" : "Visitor Registration Invitation";
            var headerGrad = isInternal ? "linear-gradient(135deg,#4338ca,#6366f1)" : "linear-gradient(135deg,#1e3a8a,#2563eb)";
            var categoryBadge = isInternal ? "FUJIFILM OVERSEAS VISITOR (SINGLE-USE LINK)" : "EXTERNAL VISITOR (SINGLE-USE LINK)";
            var subject = isInternal
                ? $"[Fujifilm Overseas Visit] Invitation from {host.Name} — Complete Your Registration (Valid {inviteMinutes} Mins)"
                : $"Visit Invitation from {host.Name} — Complete Your Visitor Registration (Valid {inviteMinutes} Mins)";

            var html = $@"
<!DOCTYPE html>
<html>
<head><meta charset='utf-8'></head>
<body style='margin:0;padding:20px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;'>
  <div style='max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;box-shadow:0 4px 16px rgba(0,0,0,0.06);'>
    <div style='background:{headerGrad};padding:22px;text-align:center;'>
      <img src='{logoUrl}' alt='Logo' style='width:46px;height:46px;border-radius:10px;object-fit:cover;margin:0 auto 10px;display:block;border:2px solid rgba(255,255,255,0.3);background:#ffffff;' />
      <h2 style='margin:0;color:#ffffff;font-size:20px;font-weight:800;'>{inviteTitle}</h2>
      <p style='margin:5px 0 0;color:#dbeafe;font-size:13px;'>Invited by {safeHostName} ({safeDept}) &bull; Branch: {safeBranch}</p>
      <p style='margin:4px 0 0;color:#bfdbfe;font-size:11px;font-weight:700;'>{categoryBadge}</p>
    </div>
    <div style='padding:24px;'>
      <p style='margin-top:0;font-size:15px;color:#1e293b;'>Hello <strong>{safeVisitorName}</strong>,</p>
      <p style='font-size:14px;color:#475569;line-height:1.55;'>
        <strong>{safeHostName}</strong> has invited you to visit <strong>{safeBranch}</strong>. Please use the secure link below to verify your email OTP and submit your visit details.
      </p>

      <div style='background:#fff7ed;border:1px solid #fed7aa;border-left:4px solid #ea580c;border-radius:8px;padding:14px 16px;margin:18px 0;'>
        <div style='font-size:13px;font-weight:800;color:#9a3412;margin-bottom:4px;'>
          ⏱️ Link Valid for {inviteMinutes} Minutes Only
        </div>
        <div style='font-size:12px;color:#c2410c;'>
          This one-time link will expire automatically at <strong>{expiresIst}</strong> if not submitted. OTP verification (valid for {otpMinutes} minutes) is required when opening the form.
        </div>
      </div>

      <div style='text-align:center;margin:26px 0 14px;'>
        <a href='{shareUrl}' style='display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:13px 30px;border-radius:8px;font-weight:bold;font-size:14px;box-shadow:0 3px 10px rgba(37,99,235,0.3);'>
          Complete Visitor Registration &rarr;
        </a>
      </div>

      <p style='text-align:center;font-size:12px;color:#64748b;margin:10px 0 0;word-break:break-all;'>
        Or open this link: <a href='{shareUrl}' style='color:#2563eb;'>{shareUrl}</a>
      </p>
    </div>
  </div>
</body>
</html>";

            return await SendEmailAsync(invite.VisitorEmail, subject, html, invite.VisitorName);
        }

        // ── 2. APPROVAL & DIGITAL GATE PASS GENERATION ──
        public async Task<bool> SendGatePassApprovalEmailAsync(Appointment appointment, Employee host, string? visitorEmail = null)
        {
            var appBaseUrl = _config["App:BaseUrl"] ?? "https://vms.mtoria.in";
            var logoUrl = $"{appBaseUrl.TrimEnd('/')}/logo.jpg";
            var passUrl = $"{appBaseUrl.TrimEnd('/')}/pass/{_crypto.EncryptPassLink(appointment.Id, appointment.VisitorMobile)}";
            var passId = $"VMS-PASS-{appointment.Id:D5}";
            var scheduledIst = FormatScheduledTimeIst(appointment.ScheduledAt);
            var icsContent = BuildAppointmentIcs(appointment, host, visitorEmail, passId, passUrl);
            var subject = $"Gate Pass Approved: {appointment.VisitorName} ({passId})";

            var html = $@"
<!DOCTYPE html>
<html>
<head><meta charset='utf-8'></head>
<body style='margin:0;padding:20px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;'>
  <div style='max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #10b981;border-radius:12px;overflow:hidden;box-shadow:0 4px 16px rgba(0,0,0,0.06);'>
    <div style='background:linear-gradient(135deg,#059669,#10b981);padding:22px;text-align:center;'>
      <img src='{logoUrl}' alt='Logo' style='width:46px;height:46px;border-radius:10px;object-fit:cover;margin:0 auto 10px;display:block;border:2px solid rgba(255,255,255,0.3);background:#ffffff;' />
      <h2 style='margin:0;color:#ffffff;font-size:20px;font-weight:800;'>DIGITAL VISITOR GATE PASS</h2>
      <p style='margin:5px 0 0;color:#d1fae5;font-size:13px;'>Status: APPROVED &amp; ACTIVE</p>
    </div>
    <div style='padding:24px;'>
      <p style='margin-top:0;font-size:15px;color:#1e293b;'>Hello <strong>{appointment.VisitorName}</strong>,</p>
      <p style='font-size:14px;color:#475569;'>
        Your visit request has been <strong>approved</strong> by <strong>{host.Name}</strong>. Please present this Digital Gate Pass at the reception or gate security.
      </p>

      <div style='background:#f0fdf4;border:2px dashed #10b981;padding:18px;border-radius:8px;margin:20px 0;'>
        <table style='width:100%;border-collapse:collapse;font-size:13px;'>
          <tr><td style='padding:6px 0;width:130px;color:#15803d;font-weight:700;'>Pass ID:</td><td style='color:#059669;font-weight:800;font-family:monospace;font-size:15px;'>{passId}</td></tr>
          <tr><td style='padding:6px 0;color:#64748b;font-weight:600;'>Visitor Name:</td><td style='color:#1e293b;font-weight:700;'>{appointment.VisitorName}</td></tr>
          <tr><td style='padding:6px 0;color:#64748b;font-weight:600;'>Mobile:</td><td style='color:#1e293b;'>{appointment.VisitorMobile}</td></tr>
          <tr><td style='padding:6px 0;color:#64748b;font-weight:600;'>Host Person:</td><td style='color:#1e293b;font-weight:600;'>{host.Name} ({host.Department ?? "Staff"})</td></tr>
          <tr><td style='padding:6px 0;color:#64748b;font-weight:600;'>Purpose:</td><td style='color:#1e293b;'>{appointment.Purpose ?? "Business Meeting"}</td></tr>
          <tr><td style='padding:6px 0;color:#64748b;font-weight:600;'>Scheduled Time:</td><td style='color:#1e293b;'>{scheduledIst}</td></tr>
          <tr><td style='padding:6px 0;color:#64748b;font-weight:600;'>Pass Status:</td><td><span style='background:#dcfce7;color:#15803d;padding:3px 10px;border-radius:6px;font-weight:800;'>APPROVED</span></td></tr>
        </table>
      </div>

      <div style='text-align:center;margin:25px 0 10px;'>
        <a href='{passUrl}' style='display:inline-block;background:#059669;color:#ffffff;text-decoration:none;padding:12px 30px;border-radius:6px;font-weight:bold;font-size:14px;'>Open My Digital Gate Pass</a>
      </div>
      <p style='text-align:center;font-size:12px;color:#94a3b8;margin:6px 0 0;'>Direct link: <a href='{passUrl}' style='color:#059669;'>{passUrl}</a></p>
    </div>
  </div>
</body>
</html>";

            var sent = false;
            if (!string.IsNullOrWhiteSpace(visitorEmail))
            {
                sent = await SendEmailAsync(visitorEmail, subject, html, appointment.VisitorName, icsContent);
            }

            if (!string.IsNullOrWhiteSpace(host.Email))
            {
                var hostSubject = $"Visitor Meeting Confirmed: {appointment.VisitorName} ({passId})";
                var hostHtml = $@"
<!DOCTYPE html>
<html>
<head><meta charset='utf-8'></head>
<body style='margin:0;padding:20px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;'>
  <div style='max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #10b981;border-radius:12px;overflow:hidden;box-shadow:0 4px 16px rgba(0,0,0,0.06);'>
    <div style='background:linear-gradient(135deg,#059669,#10b981);padding:22px;text-align:center;'>
      <img src='{logoUrl}' alt='Logo' style='width:46px;height:46px;border-radius:10px;object-fit:cover;margin:0 auto 10px;display:block;border:2px solid rgba(255,255,255,0.3);background:#ffffff;' />
      <h2 style='margin:0;color:#ffffff;font-size:20px;font-weight:800;'>VISIT APPROVED &amp; SCHEDULED</h2>
      <p style='margin:5px 0 0;color:#d1fae5;font-size:13px;'>Teams / Outlook Calendar Invite Included</p>
    </div>
    <div style='padding:24px;'>
      <p style='margin-top:0;font-size:15px;color:#1e293b;'>Hello <strong>{host.Name}</strong>,</p>
      <p style='font-size:14px;color:#475569;line-height:1.5;'>
        You have approved the visit request from <strong>{appointment.VisitorName}</strong>. A calendar meeting invite for <strong>{scheduledIst}</strong> is attached to sync directly with your <strong>Microsoft Teams / Outlook Calendar</strong>.
      </p>

      <div style='background:#f0fdf4;border:2px dashed #10b981;padding:18px;border-radius:8px;margin:20px 0;'>
        <table style='width:100%;border-collapse:collapse;font-size:13px;'>
          <tr><td style='padding:6px 0;width:130px;color:#15803d;font-weight:700;'>Pass ID:</td><td style='color:#059669;font-weight:800;font-family:monospace;font-size:15px;'>{passId}</td></tr>
          <tr><td style='padding:6px 0;color:#64748b;font-weight:600;'>Visitor Name:</td><td style='color:#1e293b;font-weight:700;'>{appointment.VisitorName}</td></tr>
          <tr><td style='padding:6px 0;color:#64748b;font-weight:600;'>Company:</td><td style='color:#1e293b;'>{(string.IsNullOrWhiteSpace(appointment.VisitorCompany) ? "N/A" : appointment.VisitorCompany)}</td></tr>
          <tr><td style='padding:6px 0;color:#64748b;font-weight:600;'>Mobile:</td><td style='color:#1e293b;'>{appointment.VisitorMobile}</td></tr>
          <tr><td style='padding:6px 0;color:#64748b;font-weight:600;'>Purpose:</td><td style='color:#1e293b;'>{appointment.Purpose ?? "Business Meeting"}</td></tr>
          <tr><td style='padding:6px 0;color:#64748b;font-weight:600;'>Scheduled Time:</td><td style='color:#1e293b;font-weight:700;'>{scheduledIst}</td></tr>
          <tr><td style='padding:6px 0;color:#64748b;font-weight:600;'>Status:</td><td><span style='background:#dcfce7;color:#15803d;padding:3px 10px;border-radius:6px;font-weight:800;'>APPROVED</span></td></tr>
        </table>
      </div>

      <p style='font-size:12px;color:#64748b;text-align:center;margin:14px 0 0;'>
        Tip: Click <strong>Accept</strong> on the calendar card above (if prompted) to confirm this slot in Microsoft Teams &amp; Outlook.
      </p>
    </div>
  </div>
</body>
</html>";
                await SendEmailAsync(host.Email, hostSubject, hostHtml, host.Name, icsContent);
                sent = true;
            }

            return sent;
        }

        // ── 3. CHECK-IN ARRIVAL NOTIFICATIONS ──
        public async Task<bool> SendVisitorArrivalAlertAsync(Visitor visitor, Employee host)
        {
            if (string.IsNullOrWhiteSpace(host.Email))
            {
                _logger.LogInformation("Host employee '{HostName}' has no email configured. Skipping visitor arrival alert.", host.Name);
                return false;
            }

            var appBaseUrl = _config["App:BaseUrl"] ?? "https://vms.mtoria.in";
            var logoUrl = $"{appBaseUrl.TrimEnd('/')}/logo.jpg";
            var badgeUrl = $"{appBaseUrl.TrimEnd('/')}/b/{_crypto.EncryptBadgeLink(visitor.Id)}";

            var subject = $"Visitor Arrival: {visitor.Name} has checked in";

            var totalText = visitor.TotalCount > 1
                ? $"<tr><td style=\"padding:6px 0;font-weight:600;color:#64748b;\">Group Size:</td><td style=\"padding:6px 0;color:#1e293b;\">{visitor.TotalCount} People {(string.IsNullOrEmpty(visitor.AdditionalNames) ? "" : $"({visitor.AdditionalNames})")}</td></tr>"
                : "";

            var html = $@"
<!DOCTYPE html>
<html>
<head><meta charset='utf-8'></head>
<body style='margin:0;padding:20px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;'>
  <div style='max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 4px 16px rgba(0,0,0,0.06);'>
    <div style='background:linear-gradient(135deg,#0f172a,#1e293b);padding:22px;text-align:center;'>
      <img src='{logoUrl}' alt='Logo' style='width:46px;height:46px;border-radius:10px;object-fit:cover;margin:0 auto 10px;display:block;border:2px solid rgba(255,255,255,0.25);background:#ffffff;' />
      <h2 style='margin:0;color:#ffffff;font-size:20px;font-weight:700;'>Visitor Management System</h2>
      <p style='margin:5px 0 0;color:#94a3b8;font-size:13px;'>Visitor Arrival Notification</p>
    </div>
    <div style='padding:24px;'>
      <p style='margin:0 0 14px;font-size:15px;color:#1e293b;'>Hello <strong>{host.Name}</strong>,</p>
      <p style='margin:0 0 18px;font-size:14px;color:#475569;line-height:1.5;'>
        Your visitor has checked in at the reception / gate and is waiting to meet you:
      </p>

      <div style='background:#f1f5f9;border-left:4px solid #2563eb;padding:16px;border-radius:6px;margin:18px 0;'>
        <table style='width:100%;border-collapse:collapse;font-size:13px;'>
          <tr><td style='padding:6px 0;width:130px;font-weight:600;color:#64748b;'>Badge ID:</td><td style='color:#2563eb;font-weight:700;font-family:monospace;font-size:14px;'>{visitor.BadgeId}</td></tr>
          <tr><td style='padding:6px 0;font-weight:600;color:#64748b;'>Visitor Name:</td><td style='color:#1e293b;font-weight:600;'>{visitor.Name}</td></tr>
          <tr><td style='padding:6px 0;font-weight:600;color:#64748b;'>Mobile:</td><td style='color:#1e293b;'>{visitor.Mobile}</td></tr>
          <tr><td style='padding:6px 0;font-weight:600;color:#64748b;'>Organization:</td><td style='color:#1e293b;'>{(string.IsNullOrWhiteSpace(visitor.Company) ? "N/A" : visitor.Company)}</td></tr>
          <tr><td style='padding:6px 0;font-weight:600;color:#64748b;'>Purpose:</td><td style='color:#1e293b;'>{(string.IsNullOrWhiteSpace(visitor.Purpose) ? "Business Meeting" : visitor.Purpose)}</td></tr>
          <tr><td style='padding:6px 0;font-weight:600;color:#64748b;'>Check-In Time:</td><td style='color:#1e293b;'>{visitor.CheckIn:dd MMM yyyy, hh:mm tt}</td></tr>
          {totalText}
        </table>
      </div>

      <div style='text-align:center;margin:24px 0 10px;'>
        <a href='{badgeUrl}' style='display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:11px 26px;border-radius:6px;font-weight:bold;font-size:13px;'>View Digital Badge</a>
      </div>
    </div>
  </div>
</body>
</html>";

            return await SendEmailAsync(host.Email, subject, html, host.Name);
        }

        public async Task<bool> SendVisitorPassLinkAsync(Visitor visitor, string visitorEmail)
        {
            if (string.IsNullOrWhiteSpace(visitorEmail)) return false;

            var appBaseUrl = _config["App:BaseUrl"] ?? "https://vms.mtoria.in";
            var logoUrl = $"{appBaseUrl.TrimEnd('/')}/logo.jpg";
            var badgeUrl = $"{appBaseUrl.TrimEnd('/')}/b/{_crypto.EncryptBadgeLink(visitor.Id)}";
            var subject = $"Check-In Confirmed: Digital Visitor Pass ({visitor.BadgeId})";

            var html = $@"
<!DOCTYPE html>
<html>
<head><meta charset='utf-8'></head>
<body style='margin:0;padding:20px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;'>
  <div style='max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.06);'>
    <div style='background:linear-gradient(135deg,#059669,#10b981);padding:24px;text-align:center;'>
      <img src='{logoUrl}' alt='Logo' style='width:46px;height:46px;border-radius:10px;object-fit:cover;margin:0 auto 10px;display:block;border:2px solid rgba(255,255,255,0.3);background:#ffffff;' />
      <h2 style='margin:0;color:#ffffff;font-size:20px;font-weight:700;'>Check-In Successful</h2>
      <p style='margin:6px 0 0;color:#ecfdf5;font-size:13px;'>Your Digital Visitor Pass is now active</p>
    </div>
    <div style='padding:26px;'>
      <p style='margin:0 0 16px;font-size:15px;color:#1e293b;'>Hello <strong>{visitor.Name}</strong>,</p>
      <p style='margin:0 0 18px;font-size:14px;color:#475569;line-height:1.5;'>
        Your check-in has been successfully completed. You may present your Digital Pass when entering or exiting premises.
      </p>

      <div style='background:#f1f5f9;border-left:4px solid #10b981;padding:16px;border-radius:8px;margin:18px 0;'>
        <table style='width:100%;border-collapse:collapse;font-size:13px;'>
          <tr><td style='padding:6px 0;width:130px;font-weight:600;color:#64748b;'>Badge ID:</td><td style='color:#059669;font-weight:700;font-family:monospace;font-size:15px;'>{visitor.BadgeId}</td></tr>
          <tr><td style='padding:6px 0;font-weight:600;color:#64748b;'>Check-In Time:</td><td style='color:#1e293b;font-weight:600;'>{visitor.CheckIn:dd MMM yyyy, hh:mm tt}</td></tr>
          <tr><td style='padding:6px 0;font-weight:600;color:#64748b;'>Host / Staff:</td><td style='color:#1e293b;font-weight:600;'>{visitor.Employee?.Name ?? "Assigned Host"}</td></tr>
          <tr><td style='padding:6px 0;font-weight:600;color:#64748b;'>Purpose:</td><td style='color:#1e293b;'>{(string.IsNullOrWhiteSpace(visitor.Purpose) ? "Visit" : visitor.Purpose)}</td></tr>
          {(visitor.TotalCount > 1 ? $"<tr><td style='padding:6px 0;font-weight:600;color:#64748b;'>Group:</td><td style='color:#1e293b;'>{visitor.TotalCount} Persons</td></tr>" : "")}
        </table>
      </div>

      <div style='text-align:center;margin:26px 0 12px;'>
        <a href='{badgeUrl}' style='display:inline-block;background:#059669;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:bold;font-size:14px;box-shadow:0 3px 8px rgba(5,150,105,0.3);'>View Digital Visitor Pass</a>
      </div>
      <p style='margin:18px 0 0;font-size:12px;color:#94a3b8;text-align:center;'>
        Please keep this pass handy on your mobile during your entire visit.
      </p>
    </div>
  </div>
</body>
</html>";

            return await SendEmailAsync(visitorEmail, subject, html, visitor.Name);
        }

        // ── 4. CHECK-OUT DEPARTURE NOTIFICATIONS ──
        public async Task<bool> SendVisitorCheckOutAlertAsync(Visitor visitor, Employee host, string? visitorEmail = null)
        {
            var appBaseUrl = _config["App:BaseUrl"] ?? "https://vms.mtoria.in";
            var logoUrl = $"{appBaseUrl.TrimEnd('/')}/logo.jpg";
            var subject = $"Visitor Departure: {visitor.Name} has checked out";
            var durationText = visitor.DurationMinutes.HasValue
                ? VisitorService.FormatDuration(visitor.DurationMinutes.Value)
                : "N/A";
            var checkOutTime = visitor.CheckOut.HasValue ? visitor.CheckOut.Value.ToString("dd MMM yyyy, hh:mm tt") : IstClock.Now.ToString("dd MMM yyyy, hh:mm tt");

            var html = $@"
<!DOCTYPE html>
<html>
<head><meta charset='utf-8'></head>
<body style='margin:0;padding:20px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;'>
  <div style='max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 4px 14px rgba(0,0,0,0.06);'>
    <div style='background:linear-gradient(135deg,#334155,#1e293b);padding:22px;text-align:center;'>
      <img src='{logoUrl}' alt='Logo' style='width:46px;height:46px;border-radius:10px;object-fit:cover;margin:0 auto 10px;display:block;border:2px solid rgba(255,255,255,0.25);background:#ffffff;' />
      <h2 style='margin:0;color:#ffffff;font-size:19px;font-weight:700;'>Visitor Check-Out Notice</h2>
      <p style='margin:4px 0 0;color:#94a3b8;font-size:12px;'>Visitor has departed premises</p>
    </div>
    <div style='padding:24px;'>
      <p style='margin-top:0;font-size:15px;color:#1e293b;'>Hello <strong>{host.Name}</strong>,</p>
      <p style='font-size:14px;color:#475569;line-height:1.5;'>
        Visitor <strong>{visitor.Name}</strong> has completed their check-out at the gate/reception desk.
      </p>

      <div style='background:#f8fafc;border-left:4px solid #64748b;padding:14px;border-radius:6px;margin:16px 0;'>
        <table style='width:100%;border-collapse:collapse;font-size:13px;'>
          <tr><td style='padding:4px 0;width:130px;color:#64748b;font-weight:600;'>Badge ID:</td><td style='font-family:monospace;font-weight:700;'>{visitor.BadgeId}</td></tr>
          <tr><td style='padding:4px 0;color:#64748b;font-weight:600;'>Visitor Name:</td><td style='font-weight:600;color:#1e293b;'>{visitor.Name}</td></tr>
          <tr><td style='padding:4px 0;color:#64748b;font-weight:600;'>Company:</td><td>{(string.IsNullOrWhiteSpace(visitor.Company) ? "N/A" : visitor.Company)}</td></tr>
          <tr><td style='padding:4px 0;color:#64748b;font-weight:600;'>Check-In Time:</td><td>{visitor.CheckIn:dd MMM yyyy, hh:mm tt}</td></tr>
          <tr><td style='padding:4px 0;color:#64748b;font-weight:600;'>Check-Out Time:</td><td>{checkOutTime}</td></tr>
          <tr><td style='padding:4px 0;color:#64748b;font-weight:600;'>Total Duration:</td><td><strong style='color:#2563eb;'>{durationText}</strong></td></tr>
        </table>
      </div>
    </div>
  </div>
</body>
</html>";

            var sent = false;
            if (!string.IsNullOrWhiteSpace(host.Email))
            {
                sent = await SendEmailAsync(host.Email, subject, html, host.Name);
            }

            if (!string.IsNullOrWhiteSpace(visitorEmail))
            {
                var visitorHtml = $@"
<!DOCTYPE html>
<html>
<body style='margin:0;padding:20px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;'>
  <div style='max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:24px;'>
    <h2 style='color:#0f172a;margin-top:0;'>Thank You for Visiting!</h2>
    <p>Dear {visitor.Name},</p>
    <p>Your check-out has been recorded successfully. Visit duration: <strong>{durationText}</strong>.</p>
    <p>We look forward to welcoming you again. Have a wonderful day ahead!</p>
  </div>
</body>
</html>";
                await SendEmailAsync(visitorEmail, "Thank you for visiting us! Check-out confirmed", visitorHtml, visitor.Name);
                sent = true;
            }

            return sent;
        }

        // ── 5. MEETING DURATION COMPLETED / EXPIRY ALERT TO HOST ──
        public async Task<bool> SendMeetingExpiryAlertToHostAsync(Visitor visitor, Employee host)
        {
            if (string.IsNullOrWhiteSpace(host.Email))
            {
                _logger.LogInformation("Host employee '{HostName}' has no email configured. Skipping meeting expiry alert.", host.Name);
                return false;
            }

            var appBaseUrl = (_config["App:BaseUrl"] ?? "https://vms.mtoria.in").TrimEnd('/');
            var logoUrl = $"{appBaseUrl}/logo.jpg";
            var extendUrl = $"{appBaseUrl}/ma/{_crypto.EncryptMeetingAction(visitor.Id, "extend")}";
            var checkoutUrl = $"{appBaseUrl}/ma/{_crypto.EncryptMeetingAction(visitor.Id, "checkout")}";

            var safeVisitorName = WebUtility.HtmlEncode(visitor.Name);
            var safeHostName = WebUtility.HtmlEncode(host.Name);
            var safeCompany = WebUtility.HtmlEncode(string.IsNullOrWhiteSpace(visitor.Company) ? "N/A" : visitor.Company);
            var safePurpose = WebUtility.HtmlEncode(visitor.Purpose ?? "Business Meeting");
            var expectedOut = (visitor.ExpectedCheckOut ?? visitor.CheckIn.AddMinutes(visitor.ExpectedDurationMinutes > 0 ? visitor.ExpectedDurationMinutes : 60))
                .ToString("dd MMM yyyy, hh:mm tt");

            var subject = $"Action Required: Meeting Time Completed for {visitor.Name} ({visitor.BadgeId})";

            var html = $@"
<!DOCTYPE html>
<html>
<head><meta charset='utf-8'></head>
<body style='margin:0;padding:20px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;'>
  <div style='max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #f59e0b;border-radius:12px;overflow:hidden;box-shadow:0 4px 16px rgba(0,0,0,0.06);'>
    <div style='background:linear-gradient(135deg,#b45309,#ea580c);padding:22px;text-align:center;'>
      <img src='{logoUrl}' alt='Logo' style='width:46px;height:46px;border-radius:10px;object-fit:cover;margin:0 auto 10px;display:block;border:2px solid rgba(255,255,255,0.3);background:#ffffff;' />
      <h2 style='margin:0;color:#ffffff;font-size:20px;font-weight:800;'>MEETING TIME COMPLETED</h2>
      <p style='margin:5px 0 0;color:#ffedd5;font-size:13px;'>Extend Meeting or Check Out Visitor</p>
    </div>
    <div style='padding:24px;'>
      <p style='margin-top:0;font-size:15px;color:#1e293b;'>Hello <strong>{safeHostName}</strong>,</p>
      <p style='font-size:14px;color:#475569;line-height:1.55;'>
        The scheduled meeting duration for visitor <strong>{safeVisitorName}</strong> has been completed as of <strong>{expectedOut}</strong>. Please choose whether to extend the meeting or check out the visitor now.
      </p>

      <div style='background:#fffbeb;border:1px solid #fde68a;border-left:4px solid #d97706;padding:16px;border-radius:8px;margin:18px 0;'>
        <table style='width:100%;border-collapse:collapse;font-size:13px;'>
          <tr><td style='padding:5px 0;width:140px;color:#92400e;font-weight:700;'>Badge ID:</td><td style='font-family:monospace;font-weight:800;color:#b45309;'>{WebUtility.HtmlEncode(visitor.BadgeId)}</td></tr>
          <tr><td style='padding:5px 0;color:#64748b;font-weight:600;'>Visitor Name:</td><td style='font-weight:700;color:#1e293b;'>{safeVisitorName}</td></tr>
          <tr><td style='padding:5px 0;color:#64748b;font-weight:600;'>Company:</td><td style='color:#1e293b;'>{safeCompany}</td></tr>
          <tr><td style='padding:5px 0;color:#64748b;font-weight:600;'>Purpose:</td><td style='color:#1e293b;'>{safePurpose}</td></tr>
          <tr><td style='padding:5px 0;color:#64748b;font-weight:600;'>Check-In Time:</td><td style='color:#1e293b;'>{visitor.CheckIn:dd MMM yyyy, hh:mm tt}</td></tr>
          <tr><td style='padding:5px 0;color:#64748b;font-weight:600;'>Scheduled End:</td><td style='color:#b45309;font-weight:700;'>{expectedOut}</td></tr>
        </table>
      </div>

      <div style='text-align:center;margin:26px 0 12px;'>
        <a href='{extendUrl}' style='display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:700;font-size:14px;margin:6px;'>
          ⏱️ Extend Meeting Time
        </a>
        <a href='{checkoutUrl}' style='display:inline-block;background:#dc2626;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:700;font-size:14px;margin:6px;'>
          ✓ Check Out Visitor Now
        </a>
      </div>
      <p style='text-align:center;font-size:11px;color:#94a3b8;margin:10px 0 0;'>
        You can also extend or check out directly from the Host Portal dashboard.
      </p>
    </div>
  </div>
</body>
</html>";

            return await SendEmailAsync(host.Email, subject, html, host.Name);
        }

        public async Task<bool> TestConnectionAsync(string recipientEmail)
        {
            var host = _config["MailRelay:Host"] ?? "smtp.gmail.com";
            var port = _config.GetValue<int>("MailRelay:Port", 587);
            var subject = $"[VMS] SMTP Relay Test Message - {DateTime.UtcNow:yyyy-MM-dd HH:mm:ss} UTC";
            var body = $@"<h3>SMTP Relay Test Verification</h3>
<p>This is a test email sent from the VMS application via SMTP server <strong>{host}:{port}</strong>.</p>
<p>If you received this email, the mail relay configuration is working properly.</p>";

            return await SendEmailAsync(recipientEmail, subject, body);
        }
    }
}
