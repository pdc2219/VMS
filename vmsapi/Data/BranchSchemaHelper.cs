using Dapper;
using System.Data;

namespace VMS.API.Data
{
    /// <summary>
    /// Ensures multi-branch schema columns exist, creates default "HO Common" branch,
    /// and migrates existing unassigned users, employees, visitors, and appointments to it.
    /// IMPORTANT: DDL (ALTER TABLE) and DML (UPDATE) MUST run in separate SQL batches so SQL Server
    /// compiles the UPDATE statements after the new BranchId columns exist.
    /// </summary>
    public static class BranchSchemaHelper
    {
        public const string DefaultBranchName = "HO Common";
        public const string DefaultBranchCode = "HO";

        private static volatile bool _ensured = false;
        private static readonly SemaphoreSlim _lock = new(1, 1);

        public static async Task EnsureAsync(IDbConnection conn)
        {
            if (_ensured) return;

            await _lock.WaitAsync();
            try
            {
                if (_ensured) return;

                // Batch 1: DDL ONLY (Create Branches table & add BranchId columns)
                await conn.ExecuteAsync(@"
                    IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Branches')
                    BEGIN
                        CREATE TABLE [Branches] (
                            [Id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
                            [Code] NVARCHAR(50) NOT NULL DEFAULT '',
                            [Name] NVARCHAR(150) NOT NULL,
                            [Type] NVARCHAR(50) NOT NULL DEFAULT 'Office',
                            [Address] NVARCHAR(500) NOT NULL DEFAULT '',
                            [City] NVARCHAR(100) NOT NULL DEFAULT '',
                            [State] NVARCHAR(100) NOT NULL DEFAULT '',
                            [ContactPerson] NVARCHAR(150) NOT NULL DEFAULT '',
                            [ContactMobile] NVARCHAR(30) NOT NULL DEFAULT '',
                            [IsActive] BIT NOT NULL DEFAULT 1,
                            [CreatedAt] DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
                        );
                    END;

                    IF EXISTS (SELECT * FROM sys.tables WHERE name = 'Admins')
                       AND NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Admins') AND name = 'BranchId')
                        ALTER TABLE Admins ADD BranchId INT NULL;

                    IF EXISTS (SELECT * FROM sys.tables WHERE name = 'Employees')
                       AND NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Employees') AND name = 'BranchId')
                        ALTER TABLE Employees ADD BranchId INT NULL;

                    IF EXISTS (SELECT * FROM sys.tables WHERE name = 'Visitors')
                       AND NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Visitors') AND name = 'BranchId')
                        ALTER TABLE Visitors ADD BranchId INT NULL;

                    IF EXISTS (SELECT * FROM sys.tables WHERE name = 'Appointments')
                       AND NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Appointments') AND name = 'BranchId')
                        ALTER TABLE Appointments ADD BranchId INT NULL;

                    IF EXISTS (SELECT * FROM sys.tables WHERE name = 'VisitorInviteLinks')
                       AND NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('VisitorInviteLinks') AND name = 'BranchId')
                        ALTER TABLE VisitorInviteLinks ADD BranchId INT NULL;

                    IF EXISTS (SELECT * FROM sys.tables WHERE name = 'Employees')
                       AND NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Employees') AND name = 'CanViewAllReports')
                        ALTER TABLE Employees ADD CanViewAllReports BIT NOT NULL CONSTRAINT DF_Employees_CanViewAllReports DEFAULT 0;

                    IF EXISTS (SELECT * FROM sys.tables WHERE name = 'Visitors')
                    BEGIN
                        IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Visitors') AND name = 'ExpectedDurationMinutes')
                            ALTER TABLE Visitors ADD ExpectedDurationMinutes INT NOT NULL CONSTRAINT DF_Visitors_ExpectedDurationMinutes DEFAULT 60;
                        IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Visitors') AND name = 'ExpectedCheckOut')
                            ALTER TABLE Visitors ADD ExpectedCheckOut DATETIME2 NULL;
                        IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Visitors') AND name = 'ExpiryAlertSent')
                            ALTER TABLE Visitors ADD ExpiryAlertSent BIT NOT NULL CONSTRAINT DF_Visitors_ExpiryAlertSent DEFAULT 0;
                    END;

                    IF EXISTS (SELECT * FROM sys.tables WHERE name = 'Appointments')
                    BEGIN
                        IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Appointments') AND name = 'ExpectedDurationMinutes')
                            ALTER TABLE Appointments ADD ExpectedDurationMinutes INT NOT NULL CONSTRAINT DF_Appointments_ExpectedDurationMinutes DEFAULT 60;
                        IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Appointments') AND name = 'TripFromDate')
                            ALTER TABLE Appointments ADD TripFromDate DATETIME2 NULL;
                        IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Appointments') AND name = 'TripToDate')
                            ALTER TABLE Appointments ADD TripToDate DATETIME2 NULL;
                        IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Appointments') AND name = 'TripTiming')
                            ALTER TABLE Appointments ADD TripTiming NVARCHAR(100) NULL;
                    END;
                ");

                // Batch 2: DML ONLY (Ensure 'HO Common' exists and assign all existing unassigned records)
                await conn.ExecuteAsync(@"
                    DECLARE @DefaultBranchId INT = NULL;
                    SELECT TOP 1 @DefaultBranchId = Id
                    FROM Branches
                    WHERE LOWER(LTRIM(RTRIM(Name))) = 'ho common'
                    ORDER BY Id ASC;

                    IF @DefaultBranchId IS NULL
                    BEGIN
                        SELECT TOP 1 @DefaultBranchId = Id
                        FROM Branches
                        WHERE Code = 'HO' AND Name = 'Head Office' AND Address = 'Main Campus'
                        ORDER BY Id ASC;

                        IF @DefaultBranchId IS NOT NULL
                        BEGIN
                            UPDATE Branches SET Name = @DefaultBranchName WHERE Id = @DefaultBranchId;
                        END
                        ELSE
                        BEGIN
                            INSERT INTO Branches (Code, Name, Type, Address, City, State, ContactPerson, ContactMobile, IsActive, CreatedAt)
                            VALUES (@DefaultBranchCode, @DefaultBranchName, 'Head Office', 'Main Campus', '', '', '', '', 1, SYSUTCDATETIME());
                            SET @DefaultBranchId = CAST(SCOPE_IDENTITY() AS INT);
                        END
                    END;

                    IF @DefaultBranchId IS NOT NULL
                    BEGIN
                        UPDATE Admins
                        SET BranchId = @DefaultBranchId
                        WHERE LOWER(LTRIM(RTRIM(Username))) <> 'admin'
                          AND (BranchId IS NULL OR BranchId <= 0);

                        UPDATE Employees
                        SET BranchId = @DefaultBranchId
                        WHERE BranchId IS NULL OR BranchId <= 0;

                        UPDATE Visitors
                        SET BranchId = @DefaultBranchId
                        WHERE BranchId IS NULL OR BranchId <= 0;

                        UPDATE Appointments
                        SET BranchId = @DefaultBranchId
                        WHERE BranchId IS NULL OR BranchId <= 0;

                        IF EXISTS (SELECT * FROM sys.tables WHERE name = 'VisitorInviteLinks')
                        BEGIN
                            UPDATE VisitorInviteLinks
                            SET BranchId = @DefaultBranchId
                            WHERE BranchId IS NULL OR BranchId <= 0;
                        END
                    END;
                ", new { DefaultBranchName, DefaultBranchCode });

                _ensured = true;
            }
            finally
            {
                _lock.Release();
            }
        }

        public static async Task<int?> GetDefaultBranchIdAsync(IDbConnection conn)
        {
            await EnsureAsync(conn);
            return await conn.QueryFirstOrDefaultAsync<int?>(@"
                SELECT TOP 1 Id FROM Branches
                WHERE LOWER(LTRIM(RTRIM(Name))) = 'ho common'
                ORDER BY Id ASC");
        }
    }
}
