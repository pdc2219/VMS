using System.Collections.Concurrent;
using VMS.API.Repositories.Interfaces;

namespace VMS.API.Services
{
    public record MeetingExpiryDiagnostics(
        DateTime? LastRunUtc,
        int LastPendingFound,
        int LastCycleSent,
        int TotalEmailsSent,
        string? LastError);

    /// <summary>
    /// Thread-safe processor that checks overdue active visitors and sends host expiry alert emails,
    /// marking ExpiryAlertSent ONLY after confirmed SMTP delivery (with automatic retry on failures).
    /// Also invoked lazily on key API endpoints so shared-hosting IIS app-pool sleep never misses alerts.
    /// </summary>
    public class MeetingExpiryAlertProcessor
    {
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly ILogger<MeetingExpiryAlertProcessor> _logger;
        private readonly SemaphoreSlim _gate = new(1, 1);
        private readonly ConcurrentDictionary<int, DateTime> _retryNotBeforeUtc = new();

        private DateTime? _lastRunUtc;
        private int _lastPendingFound;
        private int _lastCycleSent;
        private int _totalEmailsSent;
        private string? _lastError;

        public MeetingExpiryAlertProcessor(
            IServiceScopeFactory scopeFactory,
            ILogger<MeetingExpiryAlertProcessor> logger)
        {
            _scopeFactory = scopeFactory;
            _logger = logger;
        }

        public MeetingExpiryDiagnostics GetDiagnostics() =>
            new(_lastRunUtc, _lastPendingFound, _lastCycleSent, _totalEmailsSent, _lastError);

        /// <summary>
        /// Triggers a non-blocking catch-up pass if at least 20 seconds have elapsed since the last run.
        /// </summary>
        public void TriggerCatchUpIfDue()
        {
            if (_lastRunUtc.HasValue && (DateTime.UtcNow - _lastRunUtc.Value) < TimeSpan.FromSeconds(20))
                return;

            _ = Task.Run(async () =>
            {
                try { await ProcessDueAlertsAsync(CancellationToken.None); }
                catch (Exception ex) { _logger.LogDebug(ex, "Background catch-up expiry alert check failed."); }
            });
        }

        public async Task<(int PendingFound, int SentCount, string? LastError)> ProcessDueAlertsAsync(CancellationToken ct = default)
        {
            if (!await _gate.WaitAsync(0, ct))
                return (_lastPendingFound, 0, _lastError);

            try
            {
                var nowUtc = DateTime.UtcNow;
                _lastRunUtc = nowUtc;
                _lastCycleSent = 0;

                using var scope = _scopeFactory.CreateScope();
                var visitorRepo = scope.ServiceProvider.GetRequiredService<IVisitorRepository>();
                var employeeRepo = scope.ServiceProvider.GetRequiredService<IEmployeeRepository>();
                var emailService = scope.ServiceProvider.GetRequiredService<IEmailService>();

                var overdue = await visitorRepo.GetPendingExpiryAlertsAsync();
                _lastPendingFound = overdue.Count;

                if (overdue.Count == 0)
                    return (0, 0, _lastError);

                var sentThisCycle = 0;
                foreach (var visitor in overdue)
                {
                    if (ct.IsCancellationRequested) break;

                    if (_retryNotBeforeUtc.TryGetValue(visitor.Id, out var retryAt) && nowUtc < retryAt)
                        continue;

                    try
                    {
                        var host = visitor.Employee;
                        if (host == null && visitor.EmployeeId.HasValue)
                        {
                            host = await employeeRepo.GetByIdAsync(visitor.EmployeeId.Value);
                        }

                        if (host == null || string.IsNullOrWhiteSpace(host.Email))
                        {
                            var reason = $"Host employee for visitor #{visitor.Id} ({visitor.Name}) has no email configured.";
                            _lastError = reason;
                            _logger.LogWarning(reason);
                            _retryNotBeforeUtc[visitor.Id] = nowUtc.AddMinutes(5);
                            continue;
                        }

                        var sent = await emailService.SendMeetingExpiryAlertToHostAsync(visitor, host);
                        if (sent)
                        {
                            await visitorRepo.MarkExpiryAlertSentAsync(visitor.Id);
                            _retryNotBeforeUtc.TryRemove(visitor.Id, out _);
                            sentThisCycle++;
                            Interlocked.Increment(ref _totalEmailsSent);
                            _lastError = null;
                            _logger.LogInformation("Meeting expiry alert email sent for visitor #{VisitorId} ({VisitorName}) to {HostEmail}.",
                                visitor.Id, visitor.Name, host.Email);
                        }
                        else
                        {
                            var reason = $"SMTP failed/disabled sending meeting expiry alert for visitor #{visitor.Id} to {host.Email}.";
                            _lastError = reason;
                            _logger.LogWarning(reason);
                            _retryNotBeforeUtc[visitor.Id] = nowUtc.AddMinutes(2);
                        }
                    }
                    catch (Exception ex)
                    {
                        _lastError = ex.Message;
                        _logger.LogError(ex, "Error processing meeting expiry alert for visitor {VisitorId}", visitor.Id);
                        _retryNotBeforeUtc[visitor.Id] = nowUtc.AddMinutes(2);
                    }
                }

                _lastCycleSent = sentThisCycle;
                return (overdue.Count, sentThisCycle, _lastError);
            }
            catch (Exception ex)
            {
                _lastError = ex.Message;
                _logger.LogError(ex, "Error querying pending meeting expiry alerts.");
                return (0, 0, ex.Message);
            }
            finally
            {
                _gate.Release();
            }
        }
    }

    /// <summary>
    /// Periodically monitors checked-in visitors whose expected meeting duration has elapsed
    /// and notifies their host via email with Extend / Check-Out action links.
    /// </summary>
    public class MeetingExpiryMonitorService : BackgroundService
    {
        private readonly MeetingExpiryAlertProcessor _processor;
        private readonly ILogger<MeetingExpiryMonitorService> _logger;

        public MeetingExpiryMonitorService(
            MeetingExpiryAlertProcessor processor,
            ILogger<MeetingExpiryMonitorService> logger)
        {
            _processor = processor;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(3), stoppingToken);
            }
            catch (OperationCanceledException)
            {
                return;
            }

            using var timer = new PeriodicTimer(TimeSpan.FromSeconds(20));
            do
            {
                try
                {
                    await _processor.ProcessDueAlertsAsync(stoppingToken);
                }
                catch (OperationCanceledException)
                {
                    break;
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Error in MeetingExpiryMonitorService cycle.");
                }
            }
            while (!stoppingToken.IsCancellationRequested && await timer.WaitForNextTickAsync(stoppingToken));
        }
    }
}
