using System.Security.Cryptography;
using System.Text;

namespace VMS.API.Services
{
    /// <summary>
    /// Provides authenticated AES-256-CBC + HMAC-SHA256 URL-safe token encryption
    /// so database IDs, mobile numbers, invite tokens, and actions are never exposed in URLs.
    /// </summary>
    public class UrlCryptoService
    {
        private readonly byte[] _encKey;
        private readonly byte[] _macKey;

        public UrlCryptoService(IConfiguration config)
        {
            var secret = config["App:UrlEncryptionSecret"]
                ?? config["Jwt:Secret"]
                ?? "VMS_Default_UrlEncryption_Secret_2026!";

            _encKey = SHA256.HashData(Encoding.UTF8.GetBytes(secret + "|enc"));
            _macKey = SHA256.HashData(Encoding.UTF8.GetBytes(secret + "|mac"));
        }

        public string Protect(string plaintext)
        {
            if (string.IsNullOrEmpty(plaintext)) return string.Empty;

            using var aes = Aes.Create();
            aes.Key = _encKey;
            aes.Mode = CipherMode.CBC;
            aes.Padding = PaddingMode.PKCS7;
            aes.GenerateIV();

            byte[] cipherBytes;
            using (var encryptor = aes.CreateEncryptor())
            {
                var plainBytes = Encoding.UTF8.GetBytes(plaintext);
                cipherBytes = encryptor.TransformFinalBlock(plainBytes, 0, plainBytes.Length);
            }

            // Combined = IV (16) + Ciphertext
            var payload = new byte[aes.IV.Length + cipherBytes.Length];
            Buffer.BlockCopy(aes.IV, 0, payload, 0, aes.IV.Length);
            Buffer.BlockCopy(cipherBytes, 0, payload, aes.IV.Length, cipherBytes.Length);

            // Truncated 16-byte HMAC-SHA256 for compact URL-safe integrity tag
            using var hmac = new HMACSHA256(_macKey);
            var fullMac = hmac.ComputeHash(payload);
            var finalBytes = new byte[payload.Length + 16];
            Buffer.BlockCopy(payload, 0, finalBytes, 0, payload.Length);
            Buffer.BlockCopy(fullMac, 0, finalBytes, payload.Length, 16);

            return Base64UrlEncode(finalBytes);
        }

        public string? Unprotect(string? token)
        {
            if (string.IsNullOrWhiteSpace(token)) return null;

            try
            {
                var finalBytes = Base64UrlDecode(token.Trim());
                if (finalBytes.Length < 16 + 16 + 16) return null; // IV + min block + MAC

                var payloadLen = finalBytes.Length - 16;
                var payload = new byte[payloadLen];
                var tag = new byte[16];
                Buffer.BlockCopy(finalBytes, 0, payload, 0, payloadLen);
                Buffer.BlockCopy(finalBytes, payloadLen, tag, 0, 16);

                using var hmac = new HMACSHA256(_macKey);
                var expectedMac = hmac.ComputeHash(payload);
                if (!CryptographicOperations.FixedTimeEquals(tag, expectedMac.AsSpan(0, 16)))
                    return null;

                var iv = new byte[16];
                var cipherLen = payloadLen - 16;
                var cipherBytes = new byte[cipherLen];
                Buffer.BlockCopy(payload, 0, iv, 0, 16);
                Buffer.BlockCopy(payload, 16, cipherBytes, 0, cipherLen);

                using var aes = Aes.Create();
                aes.Key = _encKey;
                aes.IV = iv;
                aes.Mode = CipherMode.CBC;
                aes.Padding = PaddingMode.PKCS7;

                using var decryptor = aes.CreateDecryptor();
                var plainBytes = decryptor.TransformFinalBlock(cipherBytes, 0, cipherBytes.Length);
                return Encoding.UTF8.GetString(plainBytes);
            }
            catch
            {
                return null;
            }
        }

        public string EncryptInvite(string rawToken, string category, bool isKiosk)
            => Protect($"inv|{rawToken}|{category}|{(isKiosk ? "1" : "0")}");

        public bool TryDecryptInvite(string code, out string rawToken, out string category, out bool isKiosk)
        {
            rawToken = string.Empty;
            category = "External";
            isKiosk = false;
            var plain = Unprotect(code);
            if (string.IsNullOrEmpty(plain)) return false;
            var parts = plain.Split('|');
            if (parts.Length < 2 || parts[0] != "inv") return false;
            rawToken = parts[1];
            if (parts.Length >= 3 && !string.IsNullOrWhiteSpace(parts[2])) category = parts[2];
            if (parts.Length >= 4) isKiosk = parts[3] == "1";
            return true;
        }

        public string EncryptPassLink(int appointmentId, string? mobile)
            => Protect($"pass|{appointmentId}|{(mobile ?? string.Empty).Trim()}");

        public bool TryDecryptPassLink(string code, out int appointmentId, out string mobile)
        {
            appointmentId = 0;
            mobile = string.Empty;
            var plain = Unprotect(code);
            if (string.IsNullOrEmpty(plain)) return false;
            var parts = plain.Split('|');
            if (parts.Length < 3 || parts[0] != "pass") return false;
            if (!int.TryParse(parts[1], out appointmentId)) return false;
            mobile = parts[2];
            return true;
        }

        public string EncryptQuickApprove(int appointmentId, string action)
            => Protect($"qa|{appointmentId}|{action.Trim().ToLowerInvariant()}");

        public bool TryDecryptQuickApprove(string code, out int appointmentId, out string action)
        {
            appointmentId = 0;
            action = "approve";
            var plain = Unprotect(code);
            if (string.IsNullOrEmpty(plain)) return false;
            var parts = plain.Split('|');
            if (parts.Length < 3 || parts[0] != "qa") return false;
            if (!int.TryParse(parts[1], out appointmentId)) return false;
            action = parts[2];
            return true;
        }

        public string EncryptBadgeLink(int visitorId)
            => Protect($"badge|{visitorId}");

        public bool TryDecryptBadgeLink(string code, out int visitorId)
        {
            visitorId = 0;
            var plain = Unprotect(code);
            if (string.IsNullOrEmpty(plain)) return false;
            var parts = plain.Split('|');
            if (parts.Length < 2 || parts[0] != "badge") return false;
            return int.TryParse(parts[1], out visitorId);
        }

        public string EncryptBranchScan(int branchId)
            => Protect($"bscan|{branchId}");

        public bool TryDecryptBranchScan(string? code, out int branchId)
        {
            branchId = 0;
            if (string.IsNullOrWhiteSpace(code)) return false;
            var plain = Unprotect(code);
            if (string.IsNullOrEmpty(plain)) return false;
            var parts = plain.Split('|');
            if (parts.Length < 2 || parts[0] != "bscan") return false;
            return int.TryParse(parts[1], out branchId) && branchId > 0;
        }

        public string EncryptMeetingAction(int visitorId, string action)
            => Protect($"ma|{visitorId}|{action.Trim().ToLowerInvariant()}");

        public bool TryDecryptMeetingAction(string? code, out int visitorId, out string action)
        {
            visitorId = 0;
            action = "extend";
            if (string.IsNullOrWhiteSpace(code)) return false;
            var plain = Unprotect(code);
            if (string.IsNullOrEmpty(plain)) return false;
            var parts = plain.Split('|');
            if (parts.Length < 3 || parts[0] != "ma") return false;
            if (!int.TryParse(parts[1], out visitorId) || visitorId <= 0) return false;
            action = parts[2];
            return true;
        }

        private static string Base64UrlEncode(byte[] data)
            => Convert.ToBase64String(data).Replace('+', '-').Replace('/', '_').TrimEnd('=');

        private static byte[] Base64UrlDecode(string input)
        {
            var s = input.Replace('-', '+').Replace('_', '/');
            switch (s.Length % 4)
            {
                case 2: s += "=="; break;
                case 3: s += "="; break;
            }
            return Convert.FromBase64String(s);
        }
    }
}
