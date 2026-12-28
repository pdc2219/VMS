using VMS.API.Data;
using VMS.API.DTOs;
using VMS.API.Models;
using VMS.API.Repositories.Interfaces;

namespace VMS.API.Services
{
    public class VisitorService
    {
        private readonly IVisitorRepository _repo;
        private readonly IEmployeeRepository _employeeRepo;
        private readonly IAppointmentRepository _appointmentRepo;
        private readonly IEmailService _emailService;
        private readonly DapperContext _dapper;
        private readonly ILogger<VisitorService> _logger;

        public VisitorService(
            IVisitorRepository repo,
            IEmployeeRepository employeeRepo,
            IAppointmentRepository appointmentRepo,
            IEmailService emailService,
            DapperContext dapper,
            ILogger<VisitorService> logger)
        {
            _repo = repo;
            _employeeRepo = employeeRepo;
            _appointmentRepo = appointmentRepo;
            _emailService = emailService;
            _dapper = dapper;
            _logger = logger;
        }

        public static VisitorDto MapToDto(Visitor v) => new()
        {
            Id = v.Id,
            BadgeId = v.BadgeId,
            Name = v.Name,
            Mobile = v.Mobile,
            Purpose = v.Purpose,
            EmployeeId = v.EmployeeId,
            EmployeeName = v.Employee?.Name,
            Company = v.Company,
            TotalCount = v.TotalCount,
            PhotoBase64 = v.PhotoBase64,
            AdditionalNames = v.AdditionalNames,
            IdType = v.IdType,
            IdNumber = v.IdNumber,
            IdPhotoBase64 = v.IdPhotoBase64,
            VehicleNo = v.VehicleNo,
            HasLaptop = v.HasLaptop,
            HasMobile = v.HasMobile,
            HasPackingBox = v.HasPackingBox,
            HasBag = v.HasBag,
            Status = v.Status,
            VisitorCategory = string.Equals(v.VisitorCategory, "Internal", StringComparison.OrdinalIgnoreCase) ? "Internal" : "External",
            BranchId = v.BranchId ?? v.Employee?.BranchId,
            BranchName = v.BranchName ?? v.Employee?.BranchName,
            BranchCode = v.BranchCode ?? v.Employee?.BranchCode,
            CheckIn = v.CheckIn,
            CheckOut = v.CheckOut,
            DurationMinutes = v.DurationMinutes,
            DurationText = v.DurationMinutes.HasValue ? FormatDuration(v.DurationMinutes.Value) : null,
            ExpectedDurationMinutes = v.ExpectedDurationMinutes > 0 ? v.ExpectedDurationMinutes : 60,
            ExpectedCheckOut = v.ExpectedCheckOut ?? v.CheckIn.AddMinutes(v.ExpectedDurationMinutes > 0 ? v.ExpectedDurationMinutes : 60),
            ExpiryAlertSent = v.ExpiryAlertSent,
            CreatedAt = v.CreatedAt
        };

        public static string FormatDuration(int totalMinutes)
        {
            var safeMinutes = Math.Max(0, totalMinutes);
            var parts = new List<string>(3);

            var remaining = safeMinutes;
            if (safeMinutes > 480) // > 8 hours counts as 1 working day (8 hrs = 1 day)
            {
                var days = safeMinutes / 480;
                remaining = safeMinutes % 480;
                parts.Add($"{days} {(days == 1 ? "day" : "days")}");
            }

            var hours = remaining / 60;
            var mins = remaining % 60;

            if (hours > 0) parts.Add($"{hours} {(hours == 1 ? "hr" : "hrs")}");
            if (mins > 0 || parts.Count == 0) parts.Add($"{mins} {(mins == 1 ? "min" : "mins")}");

            return string.Join(" ", parts);
        }

        public async Task<VisitorDto> CheckInAsync(CheckInRequest req, int? callerBranchId = null)
        {
            // Enforce requirement: Visitor pass cannot be generated without employee/host
            if (!req.EmployeeId.HasValue || req.EmployeeId.Value <= 0)
            {
                throw new ArgumentException("Host / Employee is required. Visitor pass cannot be generated without an employee/host.");
            }

            if (string.IsNullOrWhiteSpace(req.PhotoBase64) || req.PhotoBase64.Trim().Length < 200)
            {
                throw new ArgumentException("A valid visitor photograph is mandatory for check-in.");
            }

            Models.Appointment? linkedAppt = null;
            if (req.AppointmentId.HasValue && req.AppointmentId.Value > 0)
            {
                linkedAppt = await _appointmentRepo.GetByIdAsync(req.AppointmentId.Value);
                if (linkedAppt != null)
                {
                    var isInternalAppt = string.Equals(linkedAppt.VisitorCategory, "Internal", StringComparison.OrdinalIgnoreCase);
                    DateTime expiryUtc;
                    if (isInternalAppt && linkedAppt.TripToDate.HasValue)
                    {
                        expiryUtc = IstClock.AsUtc(linkedAppt.TripToDate.Value);
                    }
                    else
                    {
                        var apptDuration = linkedAppt.ExpectedDurationMinutes > 0 ? linkedAppt.ExpectedDurationMinutes : 60;
                        expiryUtc = IstClock.AsUtc(linkedAppt.ScheduledAt).AddMinutes(apptDuration);
                    }

                    if (DateTime.UtcNow > expiryUtc)
                    {
                        throw new ArgumentException("Visit Time Expire");
                    }
                }
            }

            var hostEmployee = await _employeeRepo.GetByIdAsync(req.EmployeeId.Value);
            if (hostEmployee == null)
            {
                throw new ArgumentException("Selected host / employee was not found.");
            }

            var resolvedBranchId = (req.BranchId.HasValue && req.BranchId.Value > 0 ? (int?)req.BranchId.Value : null)
                ?? hostEmployee.BranchId
                ?? callerBranchId;
            if (!resolvedBranchId.HasValue || resolvedBranchId.Value <= 0)
            {
                using var conn = _dapper.CreateConnection();
                resolvedBranchId = await BranchSchemaHelper.GetDefaultBranchIdAsync(conn);
            }

            var istNow = IstClock.Now;
            var rawDuration = req.ExpectedDurationMinutes.HasValue && req.ExpectedDurationMinutes.Value > 0
                ? req.ExpectedDurationMinutes.Value
                : (linkedAppt != null && linkedAppt.ExpectedDurationMinutes > 0 ? linkedAppt.ExpectedDurationMinutes : 60);
            var expectedDuration = Math.Clamp(rawDuration, 1, 720);
            var badgeId = await _repo.GenerateBadgeIdAsync();
            var visitor = new Visitor
            {
                BadgeId = badgeId,
                Name = req.Name,
                Mobile = req.Mobile,
                Purpose = req.Purpose,
                EmployeeId = hostEmployee.Id,
                Company = req.Company,
                TotalCount = req.TotalCount,
                PhotoBase64 = req.PhotoBase64,
                AdditionalNames = req.AdditionalNames,
                IdType = req.IdType,
                IdNumber = req.IdNumber,
                IdPhotoBase64 = req.IdPhotoBase64,
                VehicleNo = req.VehicleNo,
                HasLaptop = req.HasLaptop,
                HasMobile = req.HasMobile,
                HasPackingBox = req.HasPackingBox,
                HasBag = req.HasBag,
                Status = "in",
                VisitorCategory = string.Equals(req.VisitorCategory, "Internal", StringComparison.OrdinalIgnoreCase) ? "Internal" : "External",
                BranchId = resolvedBranchId,
                CheckIn = istNow,
                ExpectedDurationMinutes = expectedDuration,
                ExpectedCheckOut = istNow.AddMinutes(expectedDuration),
                ExpiryAlertSent = false,
                CreatedAt = istNow
            };

            var created = await _repo.CreateAsync(visitor);
            var withEmployee = await _repo.GetByIdAsync(created.Id) ?? created;
            if (withEmployee.Employee == null) withEmployee.Employee = hostEmployee;

            // Dispatch Mail Relay notification asynchronously in background
            _ = Task.Run(async () =>
            {
                try
                {
                    // 1. Alert Host Employee
                    await _emailService.SendVisitorArrivalAlertAsync(withEmployee, hostEmployee);

                    // 2. Alert Visitor if email provided
                    if (!string.IsNullOrWhiteSpace(req.Email))
                    {
                        await _emailService.SendVisitorPassLinkAsync(withEmployee, req.Email.Trim());
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Background error sending visitor arrival email via mail relay.");
                }
            });

            return MapToDto(withEmployee);
        }

        public async Task<VisitorDto?> CheckOutAsync(int id)
        {
            var visitor = await _repo.GetByIdAsync(id);
            if (visitor == null || visitor.Status == "out") return null;

            visitor.CheckOut = IstClock.Now;
            visitor.DurationMinutes = Math.Max(0, (int)(visitor.CheckOut.Value - visitor.CheckIn).TotalMinutes);
            visitor.Status = "out";

            var updated = await _repo.UpdateAsync(visitor);
            var withEmployee = await _repo.GetByIdAsync(updated.Id) ?? updated;

            // Send checkout notification email via Mail Relay (Gmail SMTP) in background
            _ = Task.Run(async () =>
            {
                try
                {
                    var host = withEmployee.Employee ?? (withEmployee.EmployeeId.HasValue ? await _employeeRepo.GetByIdAsync(withEmployee.EmployeeId.Value) : null);
                    if (host != null)
                    {
                        await _emailService.SendVisitorCheckOutAlertAsync(withEmployee, host);
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Failed to send visitor checkout email via mail relay.");
                }
            });

            return MapToDto(withEmployee);
        }

        public async Task<VisitorDto?> ExtendMeetingAsync(int id, int extendMinutes)
        {
            var updated = await _repo.ExtendMeetingAsync(id, extendMinutes);
            return updated == null ? null : MapToDto(updated);
        }

        public async Task<DashboardDto> GetDashboardAsync(int? branchId = null)
        {
            var last7Days = await _repo.GetLast7DaysCountAsync(branchId);

            return new DashboardDto
            {
                TotalToday = await _repo.CountTodayAsync(branchId),
                CurrentlyInside = await _repo.CountCurrentlyInsideAsync(branchId),
                CheckedOutToday = await _repo.CountCheckedOutTodayAsync(branchId),
                TotalThisMonth = await _repo.CountThisMonthAsync(branchId),
                TotalAllTime = await _repo.CountAllTimeAsync(branchId),
                AvgDurationMinutes = await _repo.AvgDurationAsync(branchId),
                Last7Days = last7Days.Select(x => new DailyCountDto { Date = x.Date, Count = x.Count }).ToList(),
                RecentVisitors = (await _repo.GetRecentAsync(10, branchId)).Select(MapToDto).ToList()
            };
        }
    }
}
