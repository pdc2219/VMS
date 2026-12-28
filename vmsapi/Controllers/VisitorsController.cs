using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VMS.API.DTOs;
using VMS.API.Repositories.Interfaces;
using VMS.API.Services;

namespace VMS.API.Controllers
{
    [ApiController]
    [Route("api/visitors")]
    public class VisitorsController : ControllerBase
    {
        private readonly IVisitorRepository _repo;
        private readonly VisitorService _service;
        private readonly UrlCryptoService _crypto;
        private readonly MeetingExpiryAlertProcessor _expiryProcessor;

        public VisitorsController(
            IVisitorRepository repo,
            VisitorService service,
            UrlCryptoService crypto,
            MeetingExpiryAlertProcessor expiryProcessor)
        {
            _repo = repo;
            _service = service;
            _crypto = crypto;
            _expiryProcessor = expiryProcessor;
        }

        private VisitorDto WithBadgeCode(VisitorDto dto)
        {
            dto.BadgeCode = _crypto.EncryptBadgeLink(dto.Id);
            return dto;
        }

        // POST /api/visitors/checkin
        [HttpPost("checkin")]
        public async Task<IActionResult> CheckIn([FromBody] CheckInRequest req)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);
            try
            {
                var result = await _service.CheckInAsync(req, User.GetCallerBranchId());
                return Ok(WithBadgeCode(result));
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Check-in failed: " + ex.Message });
            }
        }

        // PUT /api/visitors/{id}/checkout or POST /api/visitors/{id}/checkout
        [HttpPut("{id}/checkout")]
        [HttpPost("{id}/checkout")]
        public async Task<IActionResult> CheckOut(int id)
        {
            var result = await _service.CheckOutAsync(id);
            if (result == null) return NotFound(new { message = "Visitor not found or already checked out" });
            return Ok(WithBadgeCode(result));
        }

        // GET /api/visitors/today?branchId=
        [HttpGet("today")]
        public async Task<IActionResult> Today([FromQuery] int? branchId = null)
        {
            _expiryProcessor.TriggerCatchUpIfDue();
            var effectiveBranchId = User.ResolveEffectiveBranchId(branchId);
            var visitors = await _repo.GetTodayVisitorsAsync(effectiveBranchId);
            return Ok(visitors.Select(v => WithBadgeCode(VisitorService.MapToDto(v))));
        }

        // GET /api/visitors/search?q=&branchId=
        [HttpGet("search")]
        public async Task<IActionResult> Search([FromQuery] string q, [FromQuery] int? branchId = null)
        {
            if (string.IsNullOrWhiteSpace(q)) return BadRequest(new { message = "Query required" });
            var effectiveBranchId = User.ResolveEffectiveBranchId(branchId);
            var results = await _repo.SearchAsync(q, effectiveBranchId);
            return Ok(results.Select(v => WithBadgeCode(VisitorService.MapToDto(v))));
        }

        // GET /api/visitors?page=1&pageSize=20&fromDate=2026-08-01&toDate=2026-08-04&status=in&category=Internal&branchId=1&employeeId=5
        [HttpGet]
        public async Task<IActionResult> GetAll(
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 20,
            [FromQuery] string? date = null,
            [FromQuery] string? fromDate = null,
            [FromQuery] string? toDate = null,
            [FromQuery] string? status = null,
            [FromQuery] string? category = null,
            [FromQuery] int? branchId = null,
            [FromQuery] int? employeeId = null)
        {
            var effectiveBranchId = User.ResolveEffectiveBranchId(branchId);
            var effectiveEmpId = employeeId.HasValue && employeeId.Value > 0 ? employeeId : null;
            var visitors = await _repo.GetAllAsync(page, pageSize, date, fromDate, toDate, status, category, effectiveBranchId, effectiveEmpId);
            return Ok(visitors.Select(v => WithBadgeCode(VisitorService.MapToDto(v))));
        }

        // GET /api/visitors/overdue?employeeId=&branchId=
        [HttpGet("overdue")]
        public async Task<IActionResult> GetOverdue([FromQuery] int? employeeId = null, [FromQuery] int? branchId = null)
        {
            _expiryProcessor.TriggerCatchUpIfDue();
            var effectiveBranchId = User.ResolveEffectiveBranchId(branchId);
            var effectiveEmpId = employeeId.HasValue && employeeId.Value > 0 ? employeeId : null;
            var list = await _repo.GetOverdueMeetingsAsync(effectiveEmpId, effectiveBranchId);
            return Ok(list.Select(v => WithBadgeCode(VisitorService.MapToDto(v))));
        }

        // POST /api/visitors/process-expiry-alerts
        [Authorize]
        [HttpPost("process-expiry-alerts")]
        public async Task<IActionResult> ProcessExpiryAlertsNow(CancellationToken ct)
        {
            var (pendingFound, sentCount, lastError) = await _expiryProcessor.ProcessDueAlertsAsync(ct);
            return Ok(new { pendingFound, sentCount, lastError, diagnostics = _expiryProcessor.GetDiagnostics() });
        }

        // POST /api/visitors/{id}/extend
        [HttpPost("{id}/extend")]
        [HttpPut("{id}/extend")]
        public async Task<IActionResult> ExtendMeeting(int id, [FromBody] ExtendMeetingRequest? req)
        {
            var extendMins = req?.ExtendMinutes > 0 ? req.ExtendMinutes : 30;
            var result = await _service.ExtendMeetingAsync(id, extendMins);
            if (result == null) return NotFound(new { message = "Visitor not found or already checked out" });
            return Ok(WithBadgeCode(result));
        }

        // GET /api/visitors/resolve-meeting-action/{code}
        [HttpGet("resolve-meeting-action/{code}")]
        public async Task<IActionResult> ResolveMeetingAction(string code)
        {
            if (!_crypto.TryDecryptMeetingAction(code, out var visitorId, out var action))
                return BadRequest(new { message = "Invalid or expired meeting action link." });

            var visitor = await _repo.GetByIdAsync(visitorId);
            if (visitor == null) return NotFound(new { message = "Visitor record not found." });

            return Ok(new
            {
                action,
                visitor = WithBadgeCode(VisitorService.MapToDto(visitor))
            });
        }

        // GET /api/visitors/{id}/badge (Authenticated Reception/Admin only)
        [Authorize]
        [HttpGet("{id}/badge")]
        public async Task<IActionResult> GetBadge(int id)
        {
            var visitor = await _repo.GetByIdAsync(id);
            if (visitor == null) return NotFound(new { message = "Visitor not found" });
            if (!visitor.EmployeeId.HasValue || visitor.EmployeeId.Value <= 0 || visitor.Employee == null)
            {
                return BadRequest(new { message = "Visitor pass cannot be generated without an assigned host/employee." });
            }
            return Ok(WithBadgeCode(VisitorService.MapToDto(visitor)));
        }

        // GET /api/visitors/resolve-badge/{code}
        [HttpGet("resolve-badge/{code}")]
        public async Task<IActionResult> ResolveEncryptedBadge(string code)
        {
            if (!_crypto.TryDecryptBadgeLink(code, out var visitorId))
                return BadRequest(new { message = "Invalid or tampered badge link." });

            var visitor = await _repo.GetByIdAsync(visitorId);
            if (visitor == null) return NotFound(new { message = "Visitor not found" });
            if (!visitor.EmployeeId.HasValue || visitor.EmployeeId.Value <= 0 || visitor.Employee == null)
                return BadRequest(new { message = "Visitor pass cannot be generated without an assigned host/employee." });

            return Ok(WithBadgeCode(VisitorService.MapToDto(visitor)));
        }

        // POST /api/visitors/{id}/photo
        [HttpPost("{id}/photo")]
        [HttpPut("{id}/photo")]
        public async Task<IActionResult> UpdatePhoto(int id, [FromBody] UpdatePhotoRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.PhotoBase64))
                return BadRequest(new { message = "Photo is required" });

            var visitor = await _repo.GetByIdAsync(id);
            if (visitor == null) return NotFound(new { message = "Visitor not found" });

            visitor.PhotoBase64 = req.PhotoBase64;
            await _repo.UpdateAsync(visitor);
            return Ok(new { message = "Visitor photo updated successfully", photoBase64 = visitor.PhotoBase64 });
        }

        // GET /api/visitors/export/csv?fromDate=2026-08-01&toDate=2026-08-04&category=Internal&branchId=1&employeeId=5
        [HttpGet("export/csv")]
        public async Task<IActionResult> ExportCsv(
            [FromQuery] string? date = null,
            [FromQuery] string? fromDate = null,
            [FromQuery] string? toDate = null,
            [FromQuery] string? status = null,
            [FromQuery] string? category = null,
            [FromQuery] int? branchId = null,
            [FromQuery] int? employeeId = null)
        {
            var effectiveBranchId = User.ResolveEffectiveBranchId(branchId);
            var effectiveEmpId = employeeId.HasValue && employeeId.Value > 0 ? employeeId : null;
            var csvBytes = await _repo.ExportToCsvAsync(date, fromDate, toDate, status, category, effectiveBranchId, effectiveEmpId);
            var fileName = !string.IsNullOrWhiteSpace(fromDate) || !string.IsNullOrWhiteSpace(toDate)
                ? $"visitors_{fromDate ?? "start"}_to_{toDate ?? "end"}.csv"
                : (date != null ? $"visitors_{date}.csv" : $"visitors_{DateTime.Today:yyyy-MM-dd}.csv");
            return File(csvBytes, "text/csv", fileName);
        }

        // GET /api/visitors/dashboard?branchId=
        [HttpGet("dashboard")]
        public async Task<IActionResult> Dashboard([FromQuery] int? branchId = null)
        {
            var effectiveBranchId = User.ResolveEffectiveBranchId(branchId);
            var data = await _service.GetDashboardAsync(effectiveBranchId);
            return Ok(data);
        }
    }
}
