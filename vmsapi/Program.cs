using Dapper;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using System.Text;
using VMS.API.Data;
using VMS.API.Repositories;
using VMS.API.Repositories.Interfaces;
using VMS.API.Services;

// ── DATABASE CLI TOOLS (INSPECT / CLEAN / FIX USERS / SYNC DEPTS) ──────────────────────────────
if (args.Length > 0 && (args[0] == "db-inspect" || args[0] == "db-clean" || args[0] == "db-fix-users" || args[0] == "db-sync-depts"))
{
    var basePath = File.Exists(Path.Combine(AppContext.BaseDirectory, "appsettings.json"))
        ? AppContext.BaseDirectory
        : Path.Combine(Directory.GetCurrentDirectory(), "VMS.API");

    var config = new ConfigurationBuilder()
        .SetBasePath(basePath)
        .AddJsonFile("appsettings.json", optional: false)
        .Build();

    var connStr = config.GetConnectionString("DefaultConnection");
    using var conn = new Microsoft.Data.SqlClient.SqlConnection(connStr);
    conn.Open();

    if (args[0] == "db-sync-depts")
    {
        Console.WriteLine("=== 1. Syncing Departments from Employees to Departments Master Table ===");
        
        // Ensure Departments table exists
        using (var cmdTable = conn.CreateCommand())
        {
            cmdTable.CommandText = @"
                IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Departments')
                BEGIN
                    CREATE TABLE [Departments] (
                        [Id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
                        [Name] NVARCHAR(100) NOT NULL,
                        [Code] NVARCHAR(100) NULL,
                        [Description] NVARCHAR(250) NULL,
                        [CreatedAt] DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
                    );
                END";
            cmdTable.ExecuteNonQuery();
        }

        // Get distinct departments from Employees
        var empDepts = new List<string>();
        using (var cmdEmp = conn.CreateCommand())
        {
            cmdEmp.CommandText = "SELECT DISTINCT LTRIM(RTRIM(Department)) FROM Employees WHERE Department IS NOT NULL AND LTRIM(RTRIM(Department)) <> ''";
            using var r = cmdEmp.ExecuteReader();
            while (r.Read()) empDepts.Add(r[0].ToString()!);
        }

        Console.WriteLine($"Found {empDepts.Count} unique departments from Employees:");
        foreach (var d in empDepts) Console.WriteLine($" - {d}");

        // Get existing departments from Departments table
        var existingDepts = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        using (var cmdDept = conn.CreateCommand())
        {
            cmdDept.CommandText = "SELECT Name FROM Departments";
            using var r = cmdDept.ExecuteReader();
            while (r.Read()) existingDepts.Add(r[0].ToString()!);
        }

        int created = 0;
        foreach (var deptName in empDepts)
        {
            if (!existingDepts.Contains(deptName))
            {
                using var cmdInsert = conn.CreateCommand();
                var code = deptName.Length <= 4 ? deptName.ToUpper() : deptName.Substring(0, 3).ToUpper();
                cmdInsert.CommandText = @"
                    INSERT INTO Departments (Name, Code, Description, CreatedAt)
                    VALUES (@Name, @Code, @Desc, SYSUTCDATETIME())";
                cmdInsert.Parameters.AddWithValue("@Name", deptName);
                cmdInsert.Parameters.AddWithValue("@Code", code);
                cmdInsert.Parameters.AddWithValue("@Desc", $"Auto-created from Employee directory ({deptName})");
                cmdInsert.ExecuteNonQuery();
                created++;
                Console.WriteLine($"  [+] Created Department: '{deptName}' (Code: {code})");
            }
            else
            {
                Console.WriteLine($"  [=] Department already exists: '{deptName}'");
            }
        }

        Console.WriteLine($"\nSync Complete: {created} new departments added to Departments master.");

        // Print final departments list
        Console.WriteLine("\n=== Current Departments Master List ===");
        using (var cmdFinal = conn.CreateCommand())
        {
            cmdFinal.CommandText = "SELECT Id, Name, Code, Description FROM Departments ORDER BY Name";
            using var r = cmdFinal.ExecuteReader();
            while (r.Read())
            {
                Console.WriteLine($"ID: {r[0],3} | Name: {r[1],-25} | Code: {r[2],-6} | Desc: {r[3]}");
            }
        }

        // Update sp_Employees_Delete to try hard delete, fallback to soft delete
        Console.WriteLine("\n=== 2. Updating sp_Employees_Delete (Hard delete when possible, soft delete if historical data exists) ===");
        using (var cmdSp = conn.CreateCommand())
        {
            cmdSp.CommandText = @"
                CREATE OR ALTER PROCEDURE sp_Employees_Delete
                    @Id INT
                AS
                BEGIN
                    SET NOCOUNT ON;
                    BEGIN TRY
                        -- Try hard delete
                        DELETE FROM Employees WHERE Id = @Id;
                        SELECT 1;
                    END TRY
                    BEGIN CATCH
                        -- If foreign key constraint blocks deletion (historical visitors/appointments), soft-delete
                        UPDATE Employees SET IsActive = 0 WHERE Id = @Id;
                        SELECT 1;
                    END CATCH
                END;";
            cmdSp.ExecuteNonQuery();
            Console.WriteLine("SUCCESS: sp_Employees_Delete updated successfully!");
        }

        return;
    }

    if (args[0] == "db-inspect" || args[0] == "db-fix-users")
    {
        Console.WriteLine("=== Current Admins in Database ===");
        using (var cmdAdmin = conn.CreateCommand())
        {
            cmdAdmin.CommandText = "SELECT Id, Username, CreatedAt FROM Admins";
            using var rAdmin = cmdAdmin.ExecuteReader();
            int count = 0;
            while (rAdmin.Read())
            {
                count++;
                Console.WriteLine($"ID: {rAdmin[0]}, Username: '{rAdmin[1]}', CreatedAt: {rAdmin[2]}");
            }
            if (count == 0) Console.WriteLine("Warning: Admins table is completely EMPTY!");
        }


        Console.WriteLine("\n=== Ensuring default 'admin' and 'reception' exist with known passwords ===");
        var adminHash = BCrypt.Net.BCrypt.HashPassword("Admin@123");
        var receptionHash = BCrypt.Net.BCrypt.HashPassword("Reception@123");

        using (var cmdFix = conn.CreateCommand())
        {
            cmdFix.CommandText = @"
                IF NOT EXISTS (SELECT 1 FROM Admins WHERE Username = 'admin')
                    INSERT INTO Admins (Username, PasswordHash, CreatedAt) VALUES ('admin', '" + adminHash + @"', GETUTCDATE());
                ELSE
                    UPDATE Admins SET PasswordHash = '" + adminHash + @"' WHERE Username = 'admin';

                IF NOT EXISTS (SELECT 1 FROM Admins WHERE Username = 'reception')
                    INSERT INTO Admins (Username, PasswordHash, CreatedAt) VALUES ('reception', '" + receptionHash + @"', GETUTCDATE());
                ELSE
                    UPDATE Admins SET PasswordHash = '" + receptionHash + @"' WHERE Username = 'reception';
            ";
            cmdFix.ExecuteNonQuery();
            Console.WriteLine("SUCCESS: 'admin' password set to 'Admin@123' and 'reception' password set to 'Reception@123'!");
        }

        Console.WriteLine("\n=== Verified Users in Admins Table ===");
        using (var cmdList = conn.CreateCommand())
        {
            cmdList.CommandText = "SELECT Id, Username, CreatedAt FROM Admins";
            using var rList = cmdList.ExecuteReader();
            while (rList.Read())
            {
                Console.WriteLine($"-> Username: '{rList[1]}', ID: {rList[0]}");
            }
        }

        Console.WriteLine("\n=== Testing BCrypt Password Matches ===");
        using (var cmdVerify = conn.CreateCommand())
        {
            cmdVerify.CommandText = "SELECT Username, PasswordHash FROM Admins";
            using var rVerify = cmdVerify.ExecuteReader();
            while (rVerify.Read())
            {
                var u = rVerify[0].ToString()!;
                var h = rVerify[1].ToString()!;
                bool matchAdmin = BCrypt.Net.BCrypt.Verify("Admin@123", h);
                bool matchReception = BCrypt.Net.BCrypt.Verify("Reception@123", h);
                Console.WriteLine($"User '{u}': Match Admin@123 = {matchAdmin}, Match Reception@123 = {matchReception}");
            }
        }
        return;
    }

    if (args[0] == "db-clean")
    {
        Console.WriteLine("=== Cleaning Visitors & Appointments data (Preserving Admin, Reception, Employees) ===");
        using var cmd = conn.CreateCommand();
        cmd.CommandText = @"
            DELETE FROM Visitors;
            DELETE FROM Appointments;
            DBCC CHECKIDENT ('Visitors', RESEED, 0);
            DBCC CHECKIDENT ('Appointments', RESEED, 0);
        ";
        cmd.ExecuteNonQuery();
        Console.WriteLine("Database cleanup executed successfully!");

        cmd.CommandText = @"
            SELECT 'Admins (Admin/Reception)' AS TableName, COUNT(*) AS Cnt FROM Admins
            UNION ALL
            SELECT 'Employees', COUNT(*) FROM Employees
            UNION ALL
            SELECT 'Branches', COUNT(*) FROM Branches
            UNION ALL
            SELECT 'Departments', COUNT(*) FROM Departments
            UNION ALL
            SELECT 'Settings', COUNT(*) FROM Settings
            UNION ALL
            SELECT 'Visitors (Cleaned)', COUNT(*) FROM Visitors
            UNION ALL
            SELECT 'Appointments (Cleaned)', COUNT(*) FROM Appointments";
        using var reader = cmd.ExecuteReader();
        Console.WriteLine("\n--- Verification Report ---");
        while (reader.Read())
        {
            Console.WriteLine($"{reader[0],-30} : {reader[1],6} rows");
        }
        return;
    }
}

var builder = WebApplication.CreateBuilder(args);

// ── DATABASE (100% DAPPER + STORED PROCEDURES + EF CORE) ──────────────────────
builder.Services.AddSingleton<DapperContext>();
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection")));

// ── REPOSITORIES (DI) ─────────────────────────────────────────────────────────
builder.Services.AddScoped<IVisitorRepository, VisitorRepository>();
builder.Services.AddScoped<IEmployeeRepository, EmployeeRepository>();
builder.Services.AddScoped<IAppointmentRepository, AppointmentRepository>();
builder.Services.AddScoped<IVisitorInviteRepository, VisitorInviteRepository>();

// ── SERVICES (DI) ─────────────────────────────────────────────────────────────
builder.Services.AddScoped<VisitorService>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddSingleton<OtpService>();  // Singleton for in-memory OTP store
builder.Services.AddSingleton<UrlCryptoService>(); // AES-256 + HMAC URL token encryption
builder.Services.AddHttpClient("MetaWhatsApp", client =>
{
    client.Timeout = TimeSpan.FromSeconds(20);
});
builder.Services.AddScoped<IEmailService, EmailService>(); // Mail Relay service
builder.Services.AddSingleton<IWhatsAppService, WhatsAppService>(); // Meta WhatsApp Cloud API service
builder.Services.AddSingleton<MeetingExpiryAlertProcessor>();
builder.Services.AddHostedService<MeetingExpiryMonitorService>(); // Background monitor for visitor meeting completion alerts

// ── CONTROLLERS ───────────────────────────────────────────────────────────────
builder.Services.AddControllers()
    .AddJsonOptions(opts =>
    {
        opts.JsonSerializerOptions.PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase;
        opts.JsonSerializerOptions.DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull;
    });

// ── CORS ──────────────────────────────────────────────────────────────────────
var allowedOrigins = builder.Configuration.GetSection("AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options =>
{
    options.AddPolicy("VmsPolicy", policy =>
    {
        policy.SetIsOriginAllowed(origin =>
        {
            if (string.IsNullOrEmpty(origin)) return false;
            if (allowedOrigins.Contains(origin, StringComparer.OrdinalIgnoreCase)) return true;
            try
            {
                var uri = new Uri(origin);
                return uri.Host.Equals("localhost", StringComparison.OrdinalIgnoreCase)
                    || uri.Host.EndsWith("mtoria.in", StringComparison.OrdinalIgnoreCase);
            }
            catch
            {
                return false;
            }
        })
        .AllowAnyHeader()
        .AllowAnyMethod()
        .AllowCredentials();
    });
});

// ── JWT AUTHENTICATION ────────────────────────────────────────────────────────
var jwtSecret = builder.Configuration["Jwt:Secret"]
    ?? throw new InvalidOperationException("JWT Secret not configured");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = builder.Configuration["Jwt:Issuer"],
            ValidAudience = builder.Configuration["Jwt:Audience"],
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret))
        };
    });

builder.Services.AddAuthorization();

// ── SWAGGER ───────────────────────────────────────────────────────────────────
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "VMS API",
        Version = "v1",
        Description = "Visitor Management System REST API (Full Dapper)"
    });

    // JWT support in Swagger UI
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Description = "JWT Authorization header. Enter: Bearer {token}",
        Name = "Authorization",
        In = ParameterLocation.Header,
        Type = SecuritySchemeType.ApiKey,
        Scheme = "Bearer"
    });

    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
            },
            Array.Empty<string>()
        }
    });
});

var app = builder.Build();

// ── MIDDLEWARE PIPELINE ───────────────────────────────────────────────────────
app.UseSwagger();
app.UseSwaggerUI(c =>
{
    c.SwaggerEndpoint("v1/swagger.json", "VMS API v1");
    c.RoutePrefix = "swagger";
});

app.UseRouting();
app.UseCors("VmsPolicy");
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

app.MapGet("/api/health", (DapperContext dapper, MeetingExpiryAlertProcessor expiryProcessor) =>
{
    expiryProcessor.TriggerCatchUpIfDue();
    try
    {
        using var conn = dapper.CreateConnection();
        conn.Open();
        return Results.Ok(new { status = "ok", db = "connected", timestampUtc = DateTime.UtcNow, expiryMonitor = expiryProcessor.GetDiagnostics() });
    }
    catch (Exception ex)
    {
        return Results.Ok(new { status = "degraded", db = "error", error = ex.Message, timestampUtc = DateTime.UtcNow, expiryMonitor = expiryProcessor.GetDiagnostics() });
    }
});

// ── DATABASE AUTO-MIGRATIONS (Non-blocking background check so IIS/Kestrel starts immediately) ──
_ = Task.Run(() =>
{
    try
    {
        using var scope = app.Services.CreateScope();
        var dapper = scope.ServiceProvider.GetRequiredService<DapperContext>();
        using var conn = dapper.CreateConnection();

        // 1. Ensure PhotoBase64 & VisitorCategory exist and VisitorInviteLinks table is up to date
        conn.Execute(@"
            IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Appointments') AND name = 'PhotoBase64')
            BEGIN
                ALTER TABLE Appointments ADD PhotoBase64 NVARCHAR(MAX) NULL;
            END;

            IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Appointments') AND name = 'VisitorCategory')
            BEGIN
                ALTER TABLE Appointments ADD VisitorCategory NVARCHAR(30) NOT NULL CONSTRAINT DF_Appointments_VisitorCategory DEFAULT 'External';
            END;

            IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Visitors') AND name = 'VisitorCategory')
            BEGIN
                ALTER TABLE Visitors ADD VisitorCategory NVARCHAR(30) NOT NULL CONSTRAINT DF_Visitors_VisitorCategory DEFAULT 'External';
            END;

            IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'VisitorInviteLinks')
            BEGIN
                CREATE TABLE [VisitorInviteLinks] (
                    [Id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
                    [Token] NVARCHAR(64) NOT NULL UNIQUE,
                    [EmployeeId] INT NULL,
                    [VisitorName] NVARCHAR(150) NOT NULL,
                    [VisitorEmail] NVARCHAR(200) NOT NULL,
                    [VisitorMobile] NVARCHAR(15) NULL,
                    [VisitorCategory] NVARCHAR(30) NOT NULL CONSTRAINT DF_VisitorInviteLinks_VisitorCategory DEFAULT 'External',
                    [IsKioskScan] BIT NOT NULL CONSTRAINT DF_VisitorInviteLinks_IsKioskScan DEFAULT 0,
                    [ExpiresAt] DATETIME2 NOT NULL,
                    [IsUsed] BIT NOT NULL DEFAULT 0,
                    [UsedAt] DATETIME2 NULL,
                    [AppointmentId] INT NULL,
                    [CreatedAt] DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
                );
            END
            ELSE
            BEGIN
                IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('VisitorInviteLinks') AND name = 'VisitorCategory')
                    ALTER TABLE VisitorInviteLinks ADD VisitorCategory NVARCHAR(30) NOT NULL CONSTRAINT DF_VisitorInviteLinks_VisitorCategory DEFAULT 'External';
                IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('VisitorInviteLinks') AND name = 'IsKioskScan')
                    ALTER TABLE VisitorInviteLinks ADD IsKioskScan BIT NOT NULL CONSTRAINT DF_VisitorInviteLinks_IsKioskScan DEFAULT 0;
                IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('VisitorInviteLinks') AND name = 'EmployeeId' AND is_nullable = 0)
                    ALTER TABLE VisitorInviteLinks ALTER COLUMN EmployeeId INT NULL;
            END;
        ");

        BranchSchemaHelper.EnsureAsync(conn).GetAwaiter().GetResult();

        // 2. Ensure sp_Appointments_Create includes PhotoBase64 & VisitorCategory
        conn.Execute(@"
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
                @CreatedAt DATETIME2 = NULL,
                @VisitorCategory NVARCHAR(30) = 'External'
            AS
            BEGIN
                SET NOCOUNT ON;
                IF @CreatedAt IS NULL SET @CreatedAt = SYSDATETIME();
                IF @VisitorCategory IS NULL OR LTRIM(RTRIM(@VisitorCategory)) = '' SET @VisitorCategory = 'External';

                INSERT INTO Appointments (
                    VisitorName, VisitorMobile, VisitorCompany, EmployeeId,
                    Purpose, ScheduledAt, Status, Notes, PhotoBase64, VisitorCategory, CreatedAt
                )
                VALUES (
                    @VisitorName, @VisitorMobile, @VisitorCompany, @EmployeeId,
                    @Purpose, @ScheduledAt, @Status, @Notes, @PhotoBase64, @VisitorCategory, @CreatedAt
                );

                DECLARE @NewId INT = SCOPE_IDENTITY();

                SELECT a.*, e.Id, e.Name, e.Department, e.Email, e.Mobile
                FROM Appointments a
                LEFT JOIN Employees e ON a.EmployeeId = e.Id
                WHERE a.Id = @NewId;
            END;
        ");

        // 3. Ensure sp_Appointments_Update includes PhotoBase64 & VisitorCategory
        conn.Execute(@"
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
                @PhotoBase64 NVARCHAR(MAX) = NULL,
                @VisitorCategory NVARCHAR(30) = NULL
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
                    PhotoBase64 = COALESCE(@PhotoBase64, PhotoBase64),
                    VisitorCategory = COALESCE(@VisitorCategory, VisitorCategory)
                WHERE Id = @Id;

                SELECT a.*, e.Id, e.Name, e.Department, e.Email, e.Mobile
                FROM Appointments a
                LEFT JOIN Employees e ON a.EmployeeId = e.Id
                WHERE a.Id = @Id;
            END;
        ");
    }
    catch (Exception ex)
    {
        var logger = app.Services.GetRequiredService<ILogger<Program>>();
        logger.LogWarning(ex, "Database schema auto-check deferred or skipped: {Message}", ex.Message);
    }
});

app.Run();
