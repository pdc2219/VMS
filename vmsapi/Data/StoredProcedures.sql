-- ============================================================================
-- VMS Stored Procedures for Full Dapper (100%) Implementation
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. VISITORS PROCEDURES
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE sp_Visitors_Create
    @BadgeId NVARCHAR(30),
    @Name NVARCHAR(150),
    @Mobile NVARCHAR(15),
    @Purpose NVARCHAR(100) = NULL,
    @EmployeeId INT = NULL,
    @Company NVARCHAR(250) = NULL,
    @TotalCount INT = 1,
    @AdditionalNames NVARCHAR(1000) = NULL,
    @PhotoBase64 NVARCHAR(MAX) = NULL,
    @IdType NVARCHAR(50) = NULL,
    @IdNumber NVARCHAR(100) = NULL,
    @IdPhotoBase64 NVARCHAR(MAX) = NULL,
    @VehicleNo NVARCHAR(20) = NULL,
    @HasLaptop BIT = 0,
    @HasMobile BIT = 0,
    @HasPackingBox BIT = 0,
    @HasBag BIT = 0,
    @Status NVARCHAR(20) = 'in',
    @CheckIn DATETIME2 = NULL,
    @CheckOut DATETIME2 = NULL,
    @DurationMinutes INT = NULL,
    @CreatedAt DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF @CheckIn IS NULL SET @CheckIn = SYSDATETIME();
    IF @CreatedAt IS NULL SET @CreatedAt = SYSDATETIME();

    INSERT INTO Visitors (
        BadgeId, Name, Mobile, Purpose, EmployeeId, Company, TotalCount,
        AdditionalNames, PhotoBase64, IdType, IdNumber, IdPhotoBase64, VehicleNo,
        HasLaptop, HasMobile, HasPackingBox, HasBag, Status, CheckIn, CheckOut, DurationMinutes, CreatedAt
    )
    VALUES (
        @BadgeId, @Name, @Mobile, @Purpose, @EmployeeId, @Company, @TotalCount,
        @AdditionalNames, @PhotoBase64, @IdType, @IdNumber, @IdPhotoBase64, @VehicleNo,
        @HasLaptop, @HasMobile, @HasPackingBox, @HasBag, @Status, @CheckIn, @CheckOut, @DurationMinutes, @CreatedAt
    );

    DECLARE @NewId INT = SCOPE_IDENTITY();

    SELECT v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile
    FROM Visitors v
    LEFT JOIN Employees e ON v.EmployeeId = e.Id
    WHERE v.Id = @NewId;
END;
GO

CREATE OR ALTER PROCEDURE sp_Visitors_Update
    @Id INT,
    @Name NVARCHAR(150) = NULL,
    @Mobile NVARCHAR(15) = NULL,
    @Purpose NVARCHAR(100) = NULL,
    @EmployeeId INT = NULL,
    @Company NVARCHAR(200) = NULL,
    @TotalCount INT = NULL,
    @PhotoBase64 NVARCHAR(MAX) = NULL,
    @AdditionalNames NVARCHAR(MAX) = NULL,
    @IdType NVARCHAR(50) = NULL,
    @IdNumber NVARCHAR(100) = NULL,
    @IdPhotoBase64 NVARCHAR(MAX) = NULL,
    @VehicleNo NVARCHAR(50) = NULL,
    @HasLaptop BIT = NULL,
    @HasMobile BIT = NULL,
    @HasPackingBox BIT = NULL,
    @HasBag BIT = NULL,
    @Status NVARCHAR(20) = NULL,
    @CheckOut DATETIME2 = NULL,
    @DurationMinutes INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE Visitors
    SET Name = COALESCE(@Name, Name),
        Mobile = COALESCE(@Mobile, Mobile),
        Purpose = COALESCE(@Purpose, Purpose),
        EmployeeId = COALESCE(@EmployeeId, EmployeeId),
        Company = COALESCE(@Company, Company),
        TotalCount = COALESCE(@TotalCount, TotalCount),
        PhotoBase64 = COALESCE(@PhotoBase64, PhotoBase64),
        AdditionalNames = COALESCE(@AdditionalNames, AdditionalNames),
        IdType = COALESCE(@IdType, IdType),
        IdNumber = COALESCE(@IdNumber, IdNumber),
        IdPhotoBase64 = COALESCE(@IdPhotoBase64, IdPhotoBase64),
        VehicleNo = COALESCE(@VehicleNo, VehicleNo),
        HasLaptop = COALESCE(@HasLaptop, HasLaptop),
        HasMobile = COALESCE(@HasMobile, HasMobile),
        HasPackingBox = COALESCE(@HasPackingBox, HasPackingBox),
        HasBag = COALESCE(@HasBag, HasBag),
        Status = COALESCE(@Status, Status),
        CheckOut = COALESCE(@CheckOut, CheckOut),
        DurationMinutes = COALESCE(@DurationMinutes, DurationMinutes)
    WHERE Id = @Id;

    SELECT v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile
    FROM Visitors v
    LEFT JOIN Employees e ON v.EmployeeId = e.Id
    WHERE v.Id = @Id;
END;
GO

CREATE OR ALTER PROCEDURE sp_Visitors_GetById
    @Id INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile
    FROM Visitors v
    LEFT JOIN Employees e ON v.EmployeeId = e.Id
    WHERE v.Id = @Id;
END;
GO

CREATE OR ALTER PROCEDURE sp_Visitors_GetByBadgeId
    @BadgeId NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile
    FROM Visitors v
    LEFT JOIN Employees e ON v.EmployeeId = e.Id
    WHERE v.BadgeId = @BadgeId;
END;
GO

CREATE OR ALTER PROCEDURE sp_Visitors_GetToday
AS
BEGIN
    SET NOCOUNT ON;
    SELECT v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile
    FROM Visitors v
    LEFT JOIN Employees e ON v.EmployeeId = e.Id
    WHERE CAST(v.CheckIn AS DATE) = CAST(SYSDATETIME() AS DATE)
    ORDER BY v.CheckIn DESC;
END;
GO

CREATE OR ALTER PROCEDURE sp_Visitors_Search
    @Query NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP 20 v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile
    FROM Visitors v
    LEFT JOIN Employees e ON v.EmployeeId = e.Id
    WHERE v.Name LIKE '%' + @Query + '%'
       OR v.Mobile LIKE '%' + @Query + '%'
       OR v.BadgeId LIKE '%' + @Query + '%'
    ORDER BY v.CheckIn DESC;
END;
GO

CREATE OR ALTER PROCEDURE sp_Visitors_GetAll
    @Page INT = 1,
    @PageSize INT = 20,
    @Date NVARCHAR(50) = NULL,
    @Status NVARCHAR(20) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @ParsedDate DATE = NULL;
    IF @Date IS NOT NULL AND ISDATE(@Date) = 1
        SET @ParsedDate = CAST(@Date AS DATE);

    SELECT v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile
    FROM Visitors v
    LEFT JOIN Employees e ON v.EmployeeId = e.Id
    WHERE (@ParsedDate IS NULL OR CAST(v.CheckIn AS DATE) = @ParsedDate)
      AND (@Status IS NULL OR @Status = '' OR v.Status = @Status)
    ORDER BY v.CheckIn DESC
    OFFSET (@Page - 1) * @PageSize ROWS
    FETCH NEXT @PageSize ROWS ONLY;
END;
GO

CREATE OR ALTER PROCEDURE sp_Visitors_GetDashboardStats
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Today DATE = CAST(SYSDATETIME() AS DATE);
    DECLARE @FirstDayOfMonth DATE = DATEFROMPARTS(YEAR(@Today), MONTH(@Today), 1);

    SELECT
        (SELECT COUNT(*) FROM Visitors WHERE CAST(CheckIn AS DATE) = @Today) AS TodayCount,
        (SELECT COUNT(*) FROM Visitors WHERE Status = 'in') AS CurrentlyInside,
        (SELECT COUNT(*) FROM Visitors WHERE Status = 'out' AND CAST(CheckIn AS DATE) = @Today) AS CheckedOutToday,
        (SELECT COUNT(*) FROM Visitors WHERE CheckIn >= @FirstDayOfMonth) AS ThisMonthCount,
        (SELECT COUNT(*) FROM Visitors) AS AllTimeCount,
        ISNULL((SELECT AVG(CAST(DurationMinutes AS FLOAT)) FROM Visitors WHERE DurationMinutes IS NOT NULL), 0) AS AvgDurationMinutes;
END;
GO

CREATE OR ALTER PROCEDURE sp_Visitors_GetRecent
    @Count INT = 5
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP (@Count) v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile
    FROM Visitors v
    LEFT JOIN Employees e ON v.EmployeeId = e.Id
    ORDER BY v.CheckIn DESC;
END;
GO

CREATE OR ALTER PROCEDURE sp_Visitors_CountTodayBadge
    @Prefix NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT COUNT(*) FROM Visitors WHERE BadgeId LIKE @Prefix + '%';
END;
GO

CREATE OR ALTER PROCEDURE sp_Visitors_ExportCsv
    @Date NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @ParsedDate DATE = TRY_CAST(@Date AS DATE);

    SELECT v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile
    FROM Visitors v
    LEFT JOIN Employees e ON v.EmployeeId = e.Id
    WHERE (@ParsedDate IS NULL OR CAST(v.CheckIn AS DATE) = @ParsedDate)
    ORDER BY v.CheckIn DESC;
END;
GO


-- ----------------------------------------------------------------------------
-- 2. APPOINTMENTS PROCEDURES
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE sp_Appointments_GetAll
    @Status NVARCHAR(20) = NULL,
    @Date NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @ParsedDate DATE = NULL;
    IF @Date IS NOT NULL AND ISDATE(@Date) = 1
        SET @ParsedDate = CAST(@Date AS DATE);

    SELECT a.*, e.Id, e.Name, e.Department, e.Email, e.Mobile
    FROM Appointments a
    LEFT JOIN Employees e ON a.EmployeeId = e.Id
    WHERE (@Status IS NULL OR @Status = '' OR a.Status = @Status)
      AND (@ParsedDate IS NULL OR CAST(a.ScheduledAt AS DATE) = @ParsedDate)
    ORDER BY a.ScheduledAt ASC;
END;
GO

CREATE OR ALTER PROCEDURE sp_Appointments_GetById
    @Id INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT a.*, e.Id, e.Name, e.Department, e.Email, e.Mobile
    FROM Appointments a
    LEFT JOIN Employees e ON a.EmployeeId = e.Id
    WHERE a.Id = @Id;
END;
GO

CREATE OR ALTER PROCEDURE sp_Appointments_Create
    @VisitorName NVARCHAR(150),
    @VisitorMobile NVARCHAR(15) = NULL,
    @VisitorCompany NVARCHAR(200) = NULL,
    @EmployeeId INT = NULL,
    @Purpose NVARCHAR(100) = NULL,
    @ScheduledAt DATETIME2,
    @Status NVARCHAR(20) = 'pending',
    @Notes NVARCHAR(500) = NULL,
    @PhotoBase64 NVARCHAR(MAX) = NULL,
    @CreatedAt DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF @CreatedAt IS NULL SET @CreatedAt = SYSDATETIME();

    INSERT INTO Appointments (
        VisitorName, VisitorMobile, VisitorCompany, EmployeeId,
        Purpose, ScheduledAt, Status, Notes, PhotoBase64, CreatedAt
    )
    VALUES (
        @VisitorName, @VisitorMobile, @VisitorCompany, @EmployeeId,
        @Purpose, @ScheduledAt, @Status, @Notes, @PhotoBase64, @CreatedAt
    );

    DECLARE @NewId INT = SCOPE_IDENTITY();

    SELECT a.*, e.Id, e.Name, e.Department, e.Email, e.Mobile
    FROM Appointments a
    LEFT JOIN Employees e ON a.EmployeeId = e.Id
    WHERE a.Id = @NewId;
END;
GO

CREATE OR ALTER PROCEDURE sp_Appointments_Update
    @Id INT,
    @VisitorName NVARCHAR(150) = NULL,
    @VisitorMobile NVARCHAR(15) = NULL,
    @VisitorCompany NVARCHAR(200) = NULL,
    @EmployeeId INT = NULL,
    @Purpose NVARCHAR(100) = NULL,
    @ScheduledAt DATETIME2 = NULL,
    @Status NVARCHAR(20) = NULL,
    @Notes NVARCHAR(500) = NULL,
    @PhotoBase64 NVARCHAR(MAX) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE Appointments
    SET VisitorName = COALESCE(@VisitorName, VisitorName),
        VisitorMobile = COALESCE(@VisitorMobile, VisitorMobile),
        VisitorCompany = COALESCE(@VisitorCompany, VisitorCompany),
        EmployeeId = COALESCE(@EmployeeId, EmployeeId),
        Purpose = COALESCE(@Purpose, Purpose),
        ScheduledAt = COALESCE(@ScheduledAt, ScheduledAt),
        Status = COALESCE(@Status, Status),
        Notes = COALESCE(@Notes, Notes),
        PhotoBase64 = COALESCE(@PhotoBase64, PhotoBase64)
    WHERE Id = @Id;

    SELECT a.*, e.Id, e.Name, e.Department, e.Email, e.Mobile
    FROM Appointments a
    LEFT JOIN Employees e ON a.EmployeeId = e.Id
    WHERE a.Id = @Id;
END;
GO

CREATE OR ALTER PROCEDURE sp_Appointments_Cancel
    @Id INT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE Appointments
    SET Status = 'cancelled'
    WHERE Id = @Id;

    SELECT @@ROWCOUNT;
END;
GO

CREATE OR ALTER PROCEDURE sp_Appointments_CountPending
AS
BEGIN
    SET NOCOUNT ON;
    SELECT COUNT(*) 
    FROM Appointments 
    WHERE Status = 'pending' AND ScheduledAt >= CAST(SYSDATETIME() AS DATE);
END;
GO


-- ----------------------------------------------------------------------------
-- 3. EMPLOYEES PROCEDURES
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE sp_Employees_GetAll
    @Search NVARCHAR(150) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT * 
    FROM Employees
    WHERE IsActive = 1
      AND (@Search IS NULL OR @Search = '' 
           OR Name LIKE '%' + @Search + '%' 
           OR (Department IS NOT NULL AND Department LIKE '%' + @Search + '%'))
    ORDER BY Name ASC;
END;
GO

CREATE OR ALTER PROCEDURE sp_Employees_GetById
    @Id INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT * FROM Employees WHERE Id = @Id;
END;
GO

CREATE OR ALTER PROCEDURE sp_Employees_Create
    @Name NVARCHAR(150),
    @Department NVARCHAR(100) = NULL,
    @Email NVARCHAR(200) = NULL,
    @Mobile NVARCHAR(15) = NULL,
    @IsActive BIT = 1,
    @CreatedAt DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF @CreatedAt IS NULL SET @CreatedAt = SYSDATETIME();

    INSERT INTO Employees (Name, Department, Email, Mobile, IsActive, CreatedAt)
    VALUES (@Name, @Department, @Email, @Mobile, @IsActive, @CreatedAt);

    DECLARE @NewId INT = SCOPE_IDENTITY();
    SELECT * FROM Employees WHERE Id = @NewId;
END;
GO

CREATE OR ALTER PROCEDURE sp_Employees_Update
    @Id INT,
    @Name NVARCHAR(150),
    @Department NVARCHAR(100) = NULL,
    @Email NVARCHAR(200) = NULL,
    @Mobile NVARCHAR(15) = NULL,
    @IsActive BIT = 1
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE Employees
    SET Name = @Name,
        Department = @Department,
        Email = @Email,
        Mobile = @Mobile,
        IsActive = @IsActive
    WHERE Id = @Id;

    SELECT * FROM Employees WHERE Id = @Id;
END;
GO

CREATE OR ALTER PROCEDURE sp_Employees_Delete
    @Id INT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE Employees
    SET IsActive = 0
    WHERE Id = @Id;

    SELECT @@ROWCOUNT;
END;
GO


-- ----------------------------------------------------------------------------
-- 4. SETTINGS PROCEDURES
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE sp_Settings_GetAll
AS
BEGIN
    SET NOCOUNT ON;
    SELECT [Key], [Value] FROM Settings;
END;
GO

CREATE OR ALTER PROCEDURE sp_Settings_GetByKey
    @Key NVARCHAR(100)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT [Key], [Value] FROM Settings WHERE [Key] = @Key;
END;
GO

CREATE OR ALTER PROCEDURE sp_Settings_Upsert
    @Key NVARCHAR(100),
    @Value NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (SELECT 1 FROM Settings WHERE [Key] = @Key)
    BEGIN
        UPDATE Settings
        SET [Value] = @Value,
            UpdatedAt = SYSDATETIME()
        WHERE [Key] = @Key;
    END
    ELSE
    BEGIN
        INSERT INTO Settings ([Key], [Value], UpdatedAt)
        VALUES (@Key, @Value, SYSDATETIME());
    END

    SELECT [Key], [Value] FROM Settings WHERE [Key] = @Key;
END;
GO


-- ----------------------------------------------------------------------------
-- 5. BRANCHES PROCEDURES
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE sp_Branches_GetAll
AS
BEGIN
    SET NOCOUNT ON;
    SELECT * FROM Branches ORDER BY Name ASC;
END;
GO

CREATE OR ALTER PROCEDURE sp_Branches_GetById
    @Id INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT * FROM Branches WHERE Id = @Id;
END;
GO

CREATE OR ALTER PROCEDURE sp_Branches_Create
    @Code NVARCHAR(MAX),
    @Name NVARCHAR(MAX),
    @Type NVARCHAR(MAX),
    @Address NVARCHAR(MAX),
    @City NVARCHAR(MAX),
    @State NVARCHAR(MAX),
    @ContactPerson NVARCHAR(MAX),
    @ContactMobile NVARCHAR(MAX),
    @IsActive BIT = 1,
    @CreatedAt DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF @CreatedAt IS NULL SET @CreatedAt = SYSUTCDATETIME();

    INSERT INTO Branches (Code, Name, Type, Address, City, State, ContactPerson, ContactMobile, IsActive, CreatedAt)
    VALUES (@Code, @Name, @Type, @Address, @City, @State, @ContactPerson, @ContactMobile, @IsActive, @CreatedAt);

    DECLARE @NewId INT = SCOPE_IDENTITY();
    SELECT * FROM Branches WHERE Id = @NewId;
END;
GO

CREATE OR ALTER PROCEDURE sp_Branches_Update
    @Id INT,
    @Code NVARCHAR(MAX),
    @Name NVARCHAR(MAX),
    @Type NVARCHAR(MAX),
    @Address NVARCHAR(MAX),
    @City NVARCHAR(MAX),
    @State NVARCHAR(MAX),
    @ContactPerson NVARCHAR(MAX),
    @ContactMobile NVARCHAR(MAX),
    @IsActive BIT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE Branches
    SET Code = @Code,
        Name = @Name,
        Type = @Type,
        Address = @Address,
        City = @City,
        State = @State,
        ContactPerson = @ContactPerson,
        ContactMobile = @ContactMobile,
        IsActive = @IsActive
    WHERE Id = @Id;

    SELECT * FROM Branches WHERE Id = @Id;
END;
GO

CREATE OR ALTER PROCEDURE sp_Branches_Delete
    @Id INT
AS
BEGIN
    SET NOCOUNT ON;
    DELETE FROM Branches WHERE Id = @Id;
    SELECT @@ROWCOUNT;
END;
GO


-- ----------------------------------------------------------------------------
-- 6. DEPARTMENTS PROCEDURES
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE sp_Departments_GetAll
AS
BEGIN
    SET NOCOUNT ON;
    SELECT * FROM Departments ORDER BY Name ASC;
END;
GO

CREATE OR ALTER PROCEDURE sp_Departments_GetById
    @Id INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT * FROM Departments WHERE Id = @Id;
END;
GO

CREATE OR ALTER PROCEDURE sp_Departments_Create
    @Name NVARCHAR(100),
    @Code NVARCHAR(100) = NULL,
    @Description NVARCHAR(250) = NULL,
    @CreatedAt DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF @CreatedAt IS NULL SET @CreatedAt = SYSUTCDATETIME();

    INSERT INTO Departments (Name, Code, Description, CreatedAt)
    VALUES (@Name, @Code, @Description, @CreatedAt);

    DECLARE @NewId INT = SCOPE_IDENTITY();
    SELECT * FROM Departments WHERE Id = @NewId;
END;
GO

CREATE OR ALTER PROCEDURE sp_Departments_Update
    @Id INT,
    @Name NVARCHAR(100),
    @Code NVARCHAR(100) = NULL,
    @Description NVARCHAR(250) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE Departments
    SET Name = @Name,
        Code = @Code,
        Description = @Description
    WHERE Id = @Id;

    SELECT * FROM Departments WHERE Id = @Id;
END;
GO

CREATE OR ALTER PROCEDURE sp_Departments_Delete
    @Id INT
AS
BEGIN
    SET NOCOUNT ON;
    DELETE FROM Departments WHERE Id = @Id;
    SELECT @@ROWCOUNT;
END;
GO


-- ----------------------------------------------------------------------------
-- 7. ADMINS / AUTH PROCEDURES
-- ----------------------------------------------------------------------------
CREATE OR ALTER PROCEDURE sp_Admins_GetByUsername
    @Username NVARCHAR(100)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT * FROM Admins WHERE Username = @Username;
END;
GO

CREATE OR ALTER PROCEDURE sp_Admins_UpdatePassword
    @Username NVARCHAR(100),
    @PasswordHash NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE Admins
    SET PasswordHash = @PasswordHash
    WHERE Username = @Username;

    SELECT @@ROWCOUNT;
END;
GO


CREATE OR ALTER PROCEDURE sp_Admins_GetAll
AS
BEGIN
    SET NOCOUNT ON;
    SELECT Id, Username, CreatedAt FROM Admins ORDER BY Username;
END;
GO

CREATE OR ALTER PROCEDURE sp_Admins_GetById
    @Id INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT Id, Username, PasswordHash, CreatedAt FROM Admins WHERE Id = @Id;
END;
GO

CREATE OR ALTER PROCEDURE sp_Admins_Create
    @Username NVARCHAR(100),
    @PasswordHash NVARCHAR(MAX),
    @CreatedAt DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF @CreatedAt IS NULL SET @CreatedAt = SYSUTCDATETIME();

    INSERT INTO Admins (Username, PasswordHash, CreatedAt)
    VALUES (@Username, @PasswordHash, @CreatedAt);

    SELECT SCOPE_IDENTITY();
END;
GO

CREATE OR ALTER PROCEDURE sp_Admins_Update
    @Id INT,
    @Username NVARCHAR(100),
    @PasswordHash NVARCHAR(MAX) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE Admins
    SET Username = @Username,
        PasswordHash = COALESCE(@PasswordHash, PasswordHash)
    WHERE Id = @Id;

    SELECT @@ROWCOUNT;
END;
GO

CREATE OR ALTER PROCEDURE sp_Admins_Delete
    @Id INT
AS
BEGIN
    SET NOCOUNT ON;
    DELETE FROM Admins WHERE Id = @Id;

    SELECT @@ROWCOUNT;
END;
GO

CREATE OR ALTER PROCEDURE sp_Visitors_GetLast7DaysCount
AS
BEGIN
    SET NOCOUNT ON;
    WITH Last7Days AS (
        SELECT 0 AS DayOffset, CAST(GETDATE() AS DATE) AS DayDate
        UNION ALL
        SELECT DayOffset + 1, DATEADD(day, -(DayOffset + 1), CAST(GETDATE() AS DATE))
        FROM Last7Days
        WHERE DayOffset < 6
    )
    SELECT 
        FORMAT(d.DayDate, 'MMM dd') AS DateLabel,
        COUNT(v.Id) AS [Count]
    FROM Last7Days d
    LEFT JOIN Visitors v ON CAST(v.CheckIn AS DATE) = d.DayDate
    GROUP BY d.DayDate
    ORDER BY d.DayDate ASC;
END;
GO
