using VMS.API.Models;

namespace VMS.API.Services
{
    public interface IEmailService
    {
        Task<bool> SendEmailAsync(string toEmail, string subject, string htmlBody, string? toName = null, string? icsCalendarContent = null);
        
        // 1. Visit Registration (to Host for approval & to Visitor for confirmation)
        Task<bool> SendAppointmentRequestToHostAsync(Appointment appointment, Employee host);
        Task<bool> SendAppointmentConfirmationToVisitorAsync(Appointment appointment, string visitorEmail);
        Task<bool> SendVisitorShareInviteEmailAsync(VisitorInviteLink invite, Employee host, string shareUrl);
        
        // 2. Approval & Digital Gate Pass Generation (to Visitor & copy to Host)
        Task<bool> SendGatePassApprovalEmailAsync(Appointment appointment, Employee host, string? visitorEmail = null);
        
        // 3. Check-In Arrival Alert (to Host & Visitor)
        Task<bool> SendVisitorArrivalAlertAsync(Visitor visitor, Employee host);
        Task<bool> SendVisitorPassLinkAsync(Visitor visitor, string visitorEmail);
        
        // 4. Check-Out Departure Notice (to Host & Visitor)
        Task<bool> SendVisitorCheckOutAlertAsync(Visitor visitor, Employee host, string? visitorEmail = null);

        // 5. Meeting Expiry / Overdue Action Alert (to Host)
        Task<bool> SendMeetingExpiryAlertToHostAsync(Visitor visitor, Employee host);

        // Diagnostics
        Task<bool> TestConnectionAsync(string recipientEmail);
    }
}
