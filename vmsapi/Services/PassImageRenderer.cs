using System.Buffers.Binary;
using System.IO.Compression;
using System.Text;
using VMS.API.Models;

namespace VMS.API.Services
{
    /// <summary>
    /// Zero-dependency pure-managed PNG generator for Visitor Gate Passes and Host Approval headers.
    /// Produces crisp corporate pass cards compatible with WhatsApp Cloud API image headers (image/png)
    /// without relying on native GDI+/Skia binaries on shared IIS hosting.
    /// </summary>
    public static class PassImageRenderer
    {
        private const int Width = 640;
        private const int Height = 380;

        public static byte[] RenderAppointmentPassPng(Appointment appt, Employee? host, string companyName = "Fujifilm India Pvt. Ltd.")
        {
            var pixels = new byte[Width * Height * 4]; // RGBA
            FillRect(pixels, 0, 0, Width, Height, 248, 250, 252);

            // Outer border
            DrawRectOutline(pixels, 10, 10, Width - 20, Height - 20, 203, 213, 225, 2);

            // Top dark corporate header
            FillRect(pixels, 12, 12, Width - 24, 68, 15, 23, 42);
            FillRect(pixels, 12, 80, Width - 24, 4, 37, 99, 235);

            var statusUpper = (appt.Status ?? "pending").Trim().ToUpperInvariant();
            var isApproved = statusUpper == "APPROVED";
            var isDone = statusUpper is "DONE" or "ARRIVED" or "COMPLETED";
            var isRejected = statusUpper is "REJECTED" or "CANCELLED";

            // Status pill in header
            var (sr, sg, sb) = isApproved ? ((byte)5, (byte)150, (byte)105)
                : isDone ? ((byte)37, (byte)99, (byte)235)
                : isRejected ? ((byte)220, (byte)38, (byte)38)
                : ((byte)217, (byte)119, (byte)6);

            FillRect(pixels, Width - 180, 26, 150, 34, sr, sg, sb);
            var statusLabel = isApproved ? "APPROVED" : isDone ? "CHECKED IN" : isRejected ? statusUpper : "PENDING";
            DrawTextCentered(pixels, Width - 180, 34, 150, statusLabel, 2, 255, 255, 255);

            DrawText(pixels, 28, 24, ToAsciiUpper(companyName), 2, 248, 250, 252);
            DrawText(pixels, 28, 52, "OFFICIAL SECURITY GATE PASS", 2, 148, 163, 184);

            // Category & Pass Token badge
            var isInternal = string.Equals(appt.VisitorCategory, "Internal", StringComparison.OrdinalIgnoreCase);
            var catText = isInternal ? "FUJIFILM OVERSEAS VISITOR" : "EXTERNAL VISITOR";
            if (isInternal)
                FillRect(pixels, 28, 98, 280, 28, 238, 242, 255);
            else
                FillRect(pixels, 28, 98, 210, 28, 239, 246, 255);

            DrawText(pixels, 38, 105, catText, 2, isInternal ? (byte)67 : (byte)29, isInternal ? (byte)56 : (byte)78, isInternal ? (byte)202 : (byte)216);

            var passCode = $"#VMS-PASS-{appt.Id:D5}";
            FillRect(pixels, Width - 220, 98, 192, 28, 241, 245, 249);
            DrawTextCentered(pixels, Width - 220, 105, 192, passCode, 2, 15, 23, 42);

            // Visitor Name
            DrawText(pixels, 28, 144, TruncateAscii(appt.VisitorName, 28), 3, 15, 23, 42);

            // Divider line
            FillRect(pixels, 28, 178, Width - 56, 2, 226, 232, 240);

            // Key-value rows
            var ist = TimeZoneInfo.ConvertTimeFromUtc(
                IstClock.AsUtc(appt.ScheduledAt),
                TimeZoneInfo.CreateCustomTimeZone("IST", TimeSpan.FromMinutes(330), "IST", "IST"));
            var schedText = ist.ToString("dd MMM yyyy, hh:mm tt");

            DrawRow(pixels, 194, "MOBILE NO", string.IsNullOrWhiteSpace(appt.VisitorMobile) ? "-" : $"+91 {appt.VisitorMobile}");
            DrawRow(pixels, 222, "HOST", TruncateAscii(host?.Name ?? appt.Employee?.Name ?? "STAFF", 28));
            DrawRow(pixels, 250, "PURPOSE", TruncateAscii(appt.Purpose ?? "MEETING", 28));
            DrawRow(pixels, 278, "SCHEDULED", schedText);
            if (!string.IsNullOrWhiteSpace(appt.BranchName))
                DrawRow(pixels, 306, "BRANCH", TruncateAscii(appt.BranchName, 28));

            // Holographic strip + footer bar
            FillRect(pixels, 12, Height - 44, Width - 24, 4, 16, 185, 129);
            FillRect(pixels, 12, Height - 40, Width - 24, 28, 241, 245, 249);
            DrawTextCentered(pixels, 12, Height - 33, Width - 24, "PRESENT THIS GATE PASS AT SECURITY CHECKPOINT", 2, 71, 85, 105);

            return EncodeRgbaToPng(pixels, Width, Height);
        }

        private static void DrawRow(byte[] pixels, int y, string label, string value)
        {
            DrawText(pixels, 28, y, label + ":", 2, 100, 116, 139);
            DrawText(pixels, 180, y, ToAsciiUpper(value), 2, 15, 23, 42);
        }

        private static string TruncateAscii(string? text, int maxLen)
        {
            var s = ToAsciiUpper(text);
            return s.Length > maxLen ? s[..(maxLen - 2)] + ".." : s;
        }

        private static string ToAsciiUpper(string? input)
        {
            if (string.IsNullOrWhiteSpace(input)) return "-";
            var sb = new StringBuilder(input.Length);
            foreach (var ch in input.ToUpperInvariant())
            {
                sb.Append(Glyphs.ContainsKey(ch) ? ch : ' ');
            }
            return sb.ToString().Trim();
        }

        private static void FillRect(byte[] buf, int x, int y, int w, int h, byte r, byte g, byte b)
        {
            int x0 = Math.Max(0, x), y0 = Math.Max(0, y);
            int x1 = Math.Min(Width, x + w), y1 = Math.Min(Height, y + h);
            for (int py = y0; py < y1; py++)
            {
                int rowOffset = py * Width * 4;
                for (int px = x0; px < x1; px++)
                {
                    int idx = rowOffset + px * 4;
                    buf[idx] = r;
                    buf[idx + 1] = g;
                    buf[idx + 2] = b;
                    buf[idx + 3] = 255;
                }
            }
        }

        private static void DrawRectOutline(byte[] buf, int x, int y, int w, int h, byte r, byte g, byte b, int thickness)
        {
            FillRect(buf, x, y, w, thickness, r, g, b);
            FillRect(buf, x, y + h - thickness, w, thickness, r, g, b);
            FillRect(buf, x, y, thickness, h, r, g, b);
            FillRect(buf, x + w - thickness, y, thickness, h, r, g, b);
        }

        private static void DrawTextCentered(byte[] buf, int boxX, int y, int boxW, string text, int scale, byte r, byte g, byte b)
        {
            int textW = text.Length * 6 * scale;
            int startX = boxX + Math.Max(4, (boxW - textW) / 2);
            DrawText(buf, startX, y, text, scale, r, g, b);
        }

        private static void DrawText(byte[] buf, int x, int y, string text, int scale, byte r, byte g, byte b)
        {
            int cursor = x;
            foreach (char ch in text)
            {
                if (Glyphs.TryGetValue(ch, out var rows))
                {
                    for (int row = 0; row < 7; row++)
                    {
                        byte bits = rows[row];
                        for (int col = 0; col < 5; col++)
                        {
                            if ((bits & (1 << (4 - col))) != 0)
                            {
                                FillRect(buf, cursor + col * scale, y + row * scale, scale, scale, r, g, b);
                            }
                        }
                    }
                }
                cursor += 6 * scale;
                if (cursor > Width - 20) break;
            }
        }

        private static byte[] EncodeRgbaToPng(byte[] rgba, int width, int height)
        {
            using var ms = new MemoryStream();
            // PNG signature
            ms.Write(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 });

            // IHDR
            var ihdr = new byte[13];
            BinaryPrimitives.WriteInt32BigEndian(ihdr.AsSpan(0, 4), width);
            BinaryPrimitives.WriteInt32BigEndian(ihdr.AsSpan(4, 4), height);
            ihdr[8] = 8; // bit depth
            ihdr[9] = 6; // RGBA
            WriteChunk(ms, "IHDR", ihdr);

            // Raw scanlines with filter byte 0 per row
            var stride = width * 4;
            var raw = new byte[(stride + 1) * height];
            for (int y = 0; y < height; y++)
            {
                raw[y * (stride + 1)] = 0;
                Buffer.BlockCopy(rgba, y * stride, raw, y * (stride + 1) + 1, stride);
            }

            byte[] compressed;
            using (var zMs = new MemoryStream())
            {
                using (var z = new ZLibStream(zMs, CompressionLevel.Optimal, leaveOpen: true))
                {
                    z.Write(raw, 0, raw.Length);
                }
                compressed = zMs.ToArray();
            }

            WriteChunk(ms, "IDAT", compressed);
            WriteChunk(ms, "IEND", Array.Empty<byte>());
            return ms.ToArray();
        }

        private static void WriteChunk(Stream output, string type, byte[] data)
        {
            Span<byte> lenBytes = stackalloc byte[4];
            BinaryPrimitives.WriteInt32BigEndian(lenBytes, data.Length);
            output.Write(lenBytes);

            var typeBytes = Encoding.ASCII.GetBytes(type);
            output.Write(typeBytes, 0, 4);
            if (data.Length > 0) output.Write(data, 0, data.Length);

            uint crc = Crc32(typeBytes, data);
            Span<byte> crcBytes = stackalloc byte[4];
            BinaryPrimitives.WriteUInt32BigEndian(crcBytes, crc);
            output.Write(crcBytes);
        }

        private static readonly uint[] CrcTable = BuildCrcTable();
        private static uint[] BuildCrcTable()
        {
            var table = new uint[256];
            for (uint n = 0; n < 256; n++)
            {
                uint c = n;
                for (int k = 0; k < 8; k++)
                    c = (c & 1) != 0 ? 0xedb88320u ^ (c >> 1) : c >> 1;
                table[n] = c;
            }
            return table;
        }

        private static uint Crc32(byte[] typeBytes, byte[] data)
        {
            uint c = 0xffffffffu;
            foreach (var b in typeBytes) c = CrcTable[(c ^ b) & 0xff] ^ (c >> 8);
            foreach (var b in data) c = CrcTable[(c ^ b) & 0xff] ^ (c >> 8);
            return c ^ 0xffffffffu;
        }

        private static readonly Dictionary<char, byte[]> Glyphs = new()
        {
            [' '] = new byte[] { 0, 0, 0, 0, 0, 0, 0 },
            ['A'] = new byte[] { 14, 17, 17, 31, 17, 17, 17 },
            ['B'] = new byte[] { 30, 17, 17, 30, 17, 17, 30 },
            ['C'] = new byte[] { 14, 17, 16, 16, 16, 17, 14 },
            ['D'] = new byte[] { 30, 17, 17, 17, 17, 17, 30 },
            ['E'] = new byte[] { 31, 16, 16, 30, 16, 16, 31 },
            ['F'] = new byte[] { 31, 16, 16, 30, 16, 16, 16 },
            ['G'] = new byte[] { 14, 17, 16, 23, 17, 17, 15 },
            ['H'] = new byte[] { 17, 17, 17, 31, 17, 17, 17 },
            ['I'] = new byte[] { 14, 4, 4, 4, 4, 4, 14 },
            ['J'] = new byte[] { 7, 2, 2, 2, 2, 18, 12 },
            ['K'] = new byte[] { 17, 18, 20, 24, 20, 18, 17 },
            ['L'] = new byte[] { 16, 16, 16, 16, 16, 16, 31 },
            ['M'] = new byte[] { 17, 27, 21, 21, 17, 17, 17 },
            ['N'] = new byte[] { 17, 25, 21, 19, 17, 17, 17 },
            ['O'] = new byte[] { 14, 17, 17, 17, 17, 17, 14 },
            ['P'] = new byte[] { 30, 17, 17, 30, 16, 16, 16 },
            ['Q'] = new byte[] { 14, 17, 17, 17, 21, 18, 13 },
            ['R'] = new byte[] { 30, 17, 17, 30, 20, 18, 17 },
            ['S'] = new byte[] { 15, 16, 16, 14, 1, 1, 30 },
            ['T'] = new byte[] { 31, 4, 4, 4, 4, 4, 4 },
            ['U'] = new byte[] { 17, 17, 17, 17, 17, 17, 14 },
            ['V'] = new byte[] { 17, 17, 17, 17, 17, 10, 4 },
            ['W'] = new byte[] { 17, 17, 17, 21, 21, 27, 17 },
            ['X'] = new byte[] { 17, 17, 10, 4, 10, 17, 17 },
            ['Y'] = new byte[] { 17, 17, 10, 4, 4, 4, 4 },
            ['Z'] = new byte[] { 31, 1, 2, 4, 8, 16, 31 },
            ['0'] = new byte[] { 14, 17, 19, 21, 25, 17, 14 },
            ['1'] = new byte[] { 4, 12, 4, 4, 4, 4, 14 },
            ['2'] = new byte[] { 14, 17, 1, 6, 8, 16, 31 },
            ['3'] = new byte[] { 30, 1, 1, 14, 1, 1, 30 },
            ['4'] = new byte[] { 2, 6, 10, 18, 31, 2, 2 },
            ['5'] = new byte[] { 31, 16, 30, 1, 1, 17, 14 },
            ['6'] = new byte[] { 6, 8, 16, 30, 17, 17, 14 },
            ['7'] = new byte[] { 31, 1, 2, 4, 8, 8, 8 },
            ['8'] = new byte[] { 14, 17, 17, 14, 17, 17, 14 },
            ['9'] = new byte[] { 14, 17, 17, 15, 1, 2, 12 },
            ['-'] = new byte[] { 0, 0, 0, 31, 0, 0, 0 },
            ['+'] = new byte[] { 0, 4, 4, 31, 4, 4, 0 },
            [':'] = new byte[] { 0, 12, 12, 0, 12, 12, 0 },
            ['.'] = new byte[] { 0, 0, 0, 0, 0, 12, 12 },
            [','] = new byte[] { 0, 0, 0, 0, 12, 4, 8 },
            ['#'] = new byte[] { 10, 31, 10, 10, 31, 10, 0 },
            ['/'] = new byte[] { 1, 2, 2, 4, 8, 8, 16 },
            ['('] = new byte[] { 2, 4, 8, 8, 8, 4, 2 },
            [')'] = new byte[] { 8, 4, 2, 2, 2, 4, 8 },
            ['&'] = new byte[] { 12, 18, 20, 8, 21, 18, 13 },
            ['*'] = new byte[] { 0, 21, 14, 31, 14, 21, 0 },
        };
    }
}
