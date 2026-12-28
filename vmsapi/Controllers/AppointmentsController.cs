using Microsoft.AspNetCore.Mvc;
using System.Text.RegularExpressions;
using VMS.API.Data;
using VMS.API.DTOs;
using VMS.API.Models;
using VMS.API.Repositories.Interfaces;
using VMS.API.Services;

namespace VMS.API.Controllers
{
    [ApiController]
    [Route("api/appointments")]
    public class AppointmentsController : ControllerBase
    {
        private readonly IAppointmentRepository _repo;
        private readonly IEmployeeRepository _employeeRepo;
        private readonly IVisitorInviteRepository _inviteRepo;
        private readonly IEmailService _emailService;
        private readonly IWhatsAppService _whatsAppService;
        private readonly UrlCryptoService _crypto;
        private readonly IConfiguration _config;
        private readonly DapperContext _dapper;
        private readonly ILogger<AppointmentsController> _logger;

        public AppointmentsController(
            IAppointmentRepository repo,
            IEmployeeRepository employeeRepo,
            IVisitorInviteRepository inviteRepo,
            IEmailService emailService,
            IWhatsAppService whatsAppService,
            UrlCryptoService crypto,
            IConfiguration config,
            DapperContext dapper,
            ILogger<AppointmentsController> logger)
        {
            _repo = repo;
            _employeeRepo = employeeRepo;
            _inviteRepo = inviteRepo;
            _emailService = emailService;
            _whatsAppService = whatsAppService;
            _crypto = crypto;
            _config = config;
            _dapper = dapper;
            _logger = logger;
        }

        // GET /api/appointments?status=pending&date=2026-08-04&branchId=1
        [HttpGet]
        public async Task<IActionResult> GetAll([FromQuery] string? status = null, [FromQuery] string? date = null, [FromQuery] int? branchId = null)
        {
            var effectiveBranchId = User.ResolveEffectiveBranchId(branchId);
            var appointments = await _repo.GetAllAsync(status, date, effectiveBranchId);
            return Ok(appointments.Select(MapToDto));
        }

        // GET /api/appointments/by-mobile/{mobile}
        [HttpGet("by-mobile/{mobile}")]
        public async Task<IActionResult> GetByMobile(string mobile)
        {
            if (string.IsNullOrWhiteSpace(mobile))
                return BadRequest(new { message = "Mobile number is required" });

            var cleaned = mobile.Trim();
            var appointments = await _repo.GetByMobileAsync(cleaned);
            return Ok(appointments.Select(MapToDto));
        }

        // GET /api/appointments/{id}
        [HttpGet("{id}")]
        public async Task<IActionResult> GetById(int id)
        {
            var appointment = await _repo.GetByIdAsync(id);
            if (appointment == null) return NotFound();
            return Ok(MapToDto(appointment));
        }

        // GET /api/appointments/resolve-pass/{code}
        [HttpGet("resolve-pass/{code}")]
        public async Task<IActionResult> ResolvePass(string code)
        {
            if (!_crypto.TryDecryptPassLink(code, out var appointmentId, out var mobile))
                return BadRequest(new { message = "Invalid or tampered pass link." });

            var appointment = await _repo.GetByIdAsync(appointmentId);
            if (appointment == null)
                return NotFound(new { message = "Pass not found." });

            var list = !string.IsNullOrWhiteSpace(mobile)
                ? await _repo.GetByMobileAsync(mobile)
                : new List<Appointment> { appointment };

            return Ok(new
            {
                appointmentId,
                mobile,
                appointment = MapToDto(appointment),
                visits = list.Select(MapToDto)
            });
        }

        // GET /api/appointments/resolve-qa/{code}
        [HttpGet("resolve-qa/{code}")]
        public async Task<IActionResult> ResolveQuickApprove(string code)
        {
            if (!_crypto.TryDecryptQuickApprove(code, out var appointmentId, out var action))
                return BadRequest(new { message = "Invalid or tampered approval link." });

            var appointment = await _repo.GetByIdAsync(appointmentId);
            if (appointment == null)
                return NotFound(new { message = $"Visit request #{appointmentId} was not found." });

            return Ok(new
            {
                id = appointmentId,
                action,
                passCode = _crypto.EncryptPassLink(appointment.Id, appointment.VisitorMobile),
                appointment = MapToDto(appointment)
            });
        }

        // POST /api/appointments
        [HttpPost]
        public async Task<IActionResult> Create([FromBody] CreateAppointmentRequest req)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);

            VisitorInviteLink? matchedInvite = null;
            if (!string.IsNullOrWhiteSpace(req.InviteToken))
            {
                var rawToken = req.InviteToken.Trim();
                if (_crypto.TryDecryptInvite(rawToken, out var decryptedToken, out _, out _))
                {
                    rawToken = decryptedToken;
                }

                matchedInvite = await _inviteRepo.GetByTokenAsync(rawToken);
                if (matchedInvite == null)
                    return BadRequest(new { message = "Invalid invite link." });
                if (matchedInvite.IsUsed)
                    return BadRequest(new { message = "This link has already been used." });

                var expiresUtc = DateTime.SpecifyKind(matchedInvite.ExpiresAt, DateTimeKind.Utc);
                if (DateTime.UtcNow > expiresUtc)
                    return BadRequest(new { message = "This link has expired. Please request a fresh link." });

                if (!matchedInvite.IsKioskScan && matchedInvite.EmployeeId.HasValue && matchedInvite.EmployeeId.Value > 0)
                {
                    req.EmployeeId = matchedInvite.EmployeeId.Value;
                }
                if (string.IsNullOrWhiteSpace(req.VisitorEmail) && !string.IsNullOrWhiteSpace(matchedInvite.VisitorEmail))
                {
                    req.VisitorEmail = matchedInvite.VisitorEmail;
                }
            }

            var resolvedCategory = matchedInvite != null
                ? (string.Equals(matchedInvite.VisitorCategory, "Internal", StringComparison.OrdinalIgnoreCase) ? "Internal" : "External")
                : (string.Equals(req.VisitorCategory, "Internal", StringComparison.OrdinalIgnoreCase) ? "Internal" : "External");

            Employee? hostEmployee = null;
            if (req.EmployeeId.HasValue && req.EmployeeId.Value > 0)
            {
                hostEmployee = await _employeeRepo.GetByIdAsync(req.EmployeeId.Value);
                if (hostEmployee == null)
                {
                    return BadRequest(new { message = "Selected host employee was not found." });
                }
            }
            else if (string.Equals(resolvedCategory, "Internal", StringComparison.OrdinalIgnoreCase))
            {
                // Internal Visitor form hides host selector: assign default host employee from backend
                var branchEmployees = req.BranchId.HasValue && req.BranchId.Value > 0
                    ? await _employeeRepo.GetAllAsync(null, req.BranchId.Value)
                    : new List<Employee>();
                hostEmployee = branchEmployees.FirstOrDefault()
                    ?? (await _employeeRepo.GetAllAsync(null, null)).FirstOrDefault();

                if (hostEmployee == null)
                {
                    return BadRequest(new { message = "No default host employee found in directory to assign this internal visit." });
                }
            }
            else
            {
                return BadRequest(new { message = "Host / Employee is required. A visit request cannot be booked without selecting an employee/host." });
            }

            // Append visitor email to notes if provided
            var notes = req.Notes;
            if (!string.IsNullOrWhiteSpace(req.VisitorEmail))
            {
                notes = string.IsNullOrWhiteSpace(notes)
                    ? $"[Email: {req.VisitorEmail.Trim()}]"
                    : $"{notes} [Email: {req.VisitorEmail.Trim()}]";
            }

            var resolvedBranchId = (req.BranchId.HasValue && req.BranchId.Value > 0 ? (int?)req.BranchId.Value : null)
                ?? matchedInvite?.BranchId
                ?? hostEmployee.BranchId
                ?? User.GetCallerBranchId();

            if (!resolvedBranchId.HasValue || resolvedBranchId.Value <= 0)
            {
                using var conn = _dapper.CreateConnection();
                resolvedBranchId = await BranchSchemaHelper.GetDefaultBranchIdAsync(conn);
            }

            var isHostDirectApproval = req.AutoApprove
                && matchedInvite == null
                && !string.Equals(User.GetCallerRole(), "reception", StringComparison.OrdinalIgnoreCase);

            var appointment = new Appointment
            {
                VisitorName = req.VisitorName,
                VisitorMobile = req.VisitorMobile,
                VisitorCompany = req.VisitorCompany,
                EmployeeId = hostEmployee.Id,
                Purpose = req.Purpose,
                ScheduledAt = IstClock.AsUtc(req.ScheduledAt),
                Status = isHostDirectApproval ? "Approved" : "pending",
                Notes = notes,
                PhotoBase64 = req.PhotoBase64,
                VisitorCategory = resolvedCategory,
                BranchId = resolvedBranchId,
                ExpectedDurationMinutes = req.ExpectedDurationMinutes.HasValue && req.ExpectedDurationMinutes.Value > 0 ? Math.Clamp(req.ExpectedDurationMinutes.Value, 10, 720) : 60,
                TripFromDate = req.TripFromDate,
                TripToDate = req.TripToDate,
                TripTiming = string.IsNullOrWhiteSpace(req.TripTiming) ? null : req.TripTiming.Trim(),
                CreatedAt = IstClock.Now
            };

            var created = await _repo.CreateAsync(appointment);
            var withEmployee = await _repo.GetByIdAsync(created.Id) ?? created;
            if (withEmployee.Employee == null) withEmployee.Employee = hostEmployee;

            if (matchedInvite != null)
            {
                await _inviteRepo.MarkUsedAsync(matchedInvite.Id, withEmployee.Id);
            }

            if (isHostDirectApproval)
            {
                TriggerGatePassEmail(withEmployee);
            }
            else
            {
                // Notify host employee & visitor via Mail Relay + WhatsApp Cloud API in background
                _ = Task.Run(async () =>
                {
                    try
                    {
                        await _emailService.SendAppointmentRequestToHostAsync(withEmployee, hostEmployee);

                        var visitorEmail = ExtractVisitorEmail(withEmployee.Notes);
                        if (!string.IsNullOrWhiteSpace(visitorEmail))
                        {
                            await _emailService.SendAppointmentConfirmationToVisitorAsync(withEmployee, visitorEmail);
                        }

                        if (_whatsAppService.IsConfigured())
                        {
                            await _whatsAppService.SendHostApprovalAsync(withEmployee, hostEmployee);
                        }
                    }
                    catch (Exception ex)
                    {
                        _logger.LogError(ex, "Failed to send appointment notifications for appointment {Id}", withEmployee.Id);
                    }
                });
            }

            return Ok(MapToDto(withEmployee));
        }

        // PUT /api/appointments/{id} or POST /api/appointments/{id}/status or POST /api/appointments/{id}
        [HttpPut("{id}")]
        [HttpPost("{id}")]
        [HttpPost("{id}/status")]
        public async Task<IActionResult> UpdateStatus(int id, [FromBody] UpdateAppointmentStatusRequest? req, [FromQuery] string? status = null)
        {
            var appointment = await _repo.GetByIdAsync(id);
            if (appointment == null) return NotFound(new { message = "Appointment not found" });

            var prevStatus = appointment.Status;
            var newStatus = req?.Status ?? status;

            if (!string.IsNullOrWhiteSpace(newStatus))
            {
                appointment.Status = newStatus.Trim();
            }

            await _repo.UpdateAsync(appointment);

            // If updated to Approved, send Gate Pass email!
            if (!string.Equals(prevStatus, "Approved", StringComparison.OrdinalIgnoreCase) &&
                string.Equals(appointment.Status, "Approved", StringComparison.OrdinalIgnoreCase))
            {
                TriggerGatePassEmail(appointment);
            }

            return Ok(new { message = "Status updated", status = appointment.Status });
        }

        // POST /api/appointments/{id}/approve
        [HttpPost("{id}/approve")]
        public async Task<IActionResult> Approve(int id)
        {
            var appointment = await _repo.GetByIdAsync(id);
            if (appointment == null) return NotFound(new { message = "Appointment not found" });

            if (!string.Equals(appointment.Status, "Approved", StringComparison.OrdinalIgnoreCase))
            {
                appointment.Status = "Approved";
                await _repo.UpdateAsync(appointment);
                TriggerGatePassEmail(appointment);
            }

            return Ok(new { message = "Appointment approved. Gate pass activated and emailed.", status = "Approved" });
        }

        // POST /api/appointments/{id}/reject
        [HttpPost("{id}/reject")]
        public async Task<IActionResult> Reject(int id)
        {
            var appointment = await _repo.GetByIdAsync(id);
            if (appointment == null) return NotFound(new { message = "Appointment not found" });

            appointment.Status = "Rejected";
            await _repo.UpdateAsync(appointment);

            return Ok(new { message = "Appointment rejected.", status = "Rejected" });
        }

        // GET /api/appointments/{id}/approve-link (SAFE REDIRECT ONLY: NEVER modifies DB on GET to prevent crawler auto-approval)
        [HttpGet("{id}/approve-link")]
        public IActionResult ApproveLinkRedirect(int id)
        {
            var appUrl = _config["App:BaseUrl"] ?? "https://vms.mtoria.in";
            var code = _crypto.EncryptQuickApprove(id, "approve");
            return Redirect($"{appUrl.TrimEnd('/')}/qa/{code}");
        }

        // GET /api/appointments/{id}/reject-link (SAFE REDIRECT ONLY)
        [HttpGet("{id}/reject-link")]
        public IActionResult RejectLinkRedirect(int id)
        {
            var appUrl = _config["App:BaseUrl"] ?? "https://vms.mtoria.in";
            var code = _crypto.EncryptQuickApprove(id, "reject");
            return Redirect($"{appUrl.TrimEnd('/')}/qa/{code}");
        }

        // POST /api/appointments/{id}/photo
        [HttpPost("{id}/photo")]
        [HttpPut("{id}/photo")]
        public async Task<IActionResult> UpdatePhoto(int id, [FromBody] UpdatePhotoRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.PhotoBase64))
                return BadRequest(new { message = "Photo is required" });

            var appointment = await _repo.GetByIdAsync(id);
            if (appointment == null) return NotFound(new { message = "Appointment not found" });

            appointment.PhotoBase64 = req.PhotoBase64;
            await _repo.UpdateAsync(appointment);
            return Ok(new { message = "Appointment photo updated successfully", photoBase64 = appointment.PhotoBase64 });
        }

        // DELETE /api/appointments/{id} or POST /api/appointments/{id}/cancel
        [HttpDelete("{id}")]
        [HttpPost("{id}/cancel")]
        public async Task<IActionResult> Cancel(int id)
        {
            var result = await _repo.DeleteAsync(id);
            if (!result) return NotFound();
            return Ok(new { message = "Appointment cancelled" });
        }

        private void TriggerGatePassEmail(Appointment appointment)
        {
            _ = Task.Run(async () =>
            {
                try
                {
                    var host = appointment.Employee ?? (appointment.EmployeeId.HasValue ? await _employeeRepo.GetByIdAsync(appointment.EmployeeId.Value) : null);
                    if (host != null)
                    {
                        var visitorEmail = ExtractVisitorEmail(appointment.Notes);
                        await _emailService.SendGatePassApprovalEmailAsync(appointment, host, visitorEmail);

                        if (_whatsAppService.IsConfigured())
                        {
                            await _whatsAppService.SendVisitorPassAsync(appointment, host);
                        }
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Failed to send gate pass notifications for appointment {Id}", appointment.Id);
                }
            });
        }

        private static string? ExtractVisitorEmail(string? notes)
        {
            if (string.IsNullOrWhiteSpace(notes)) return null;
            var match = Regex.Match(notes, @"\[Email:\s*([^\]]+)\]", RegexOptions.IgnoreCase);
            return match.Success ? match.Groups[1].Value.Trim() : null;
        }

        private static AppointmentDto MapToDto(Appointment a) => new()
        {
            Id = a.Id,
            VisitorName = a.VisitorName,
            VisitorMobile = a.VisitorMobile,
            VisitorEmail = ExtractVisitorEmail(a.Notes),
            VisitorCompany = a.VisitorCompany,
            EmployeeId = a.EmployeeId,
            EmployeeName = a.Employee?.Name,
            Purpose = a.Purpose,
            ScheduledAt = IstClock.AsUtc(a.ScheduledAt),
            Status = a.Status,
            VisitorCategory = string.Equals(a.VisitorCategory, "Internal", StringComparison.OrdinalIgnoreCase) ? "Internal" : "External",
            BranchId = a.BranchId ?? a.Employee?.BranchId,
            BranchName = a.BranchName ?? a.Employee?.BranchName,
            BranchCode = a.BranchCode ?? a.Employee?.BranchCode,
            Notes = a.Notes,
            PhotoBase64 = a.PhotoBase64,
            ExpectedDurationMinutes = a.ExpectedDurationMinutes > 0 ? a.ExpectedDurationMinutes : 60,
            TripFromDate = a.TripFromDate,
            TripToDate = a.TripToDate,
            TripTiming = a.TripTiming,
            CreatedAt = a.CreatedAt
        };
    }
}
