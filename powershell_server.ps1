# Hardened local PowerShell static server (localhost-only, traversal-safe)
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:8000/")
$basePath = [System.IO.Path]::GetFullPath($PSScriptRoot)
if (-not $basePath.EndsWith([System.IO.Path]::DirectorySeparatorChar)) {
    $basePath += [System.IO.Path]::DirectorySeparatorChar
}

$blockedExts = @(".py", ".ps1", ".patch", ".rules", ".xls", ".xlsx", ".csv", ".env", ".bak", ".bak2", ".pyc")
$blockedSegments = @(".git", ".vscode", "__pycache__", "scratch", "excel data")

try {
    $listener.Start()
    Write-Host "Server started at http://127.0.0.1:8000/"
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $req = $context.Request
        $res = $context.Response

        $res.Headers["X-Content-Type-Options"] = "nosniff"
        $res.Headers["X-Frame-Options"] = "SAMEORIGIN"
        $res.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        $res.Headers["Cache-Control"] = "no-store"

        $urlPath = $req.Url.LocalPath
        if ($urlPath -eq "/") { $urlPath = "/index.html" }

        $relPath = $urlPath.TrimStart("/").Replace("/", [System.IO.Path]::DirectorySeparatorChar)
        $filePath = [System.IO.Path]::GetFullPath((Join-Path $basePath $relPath))
        $ext = [System.IO.Path]::GetExtension($filePath).ToLowerInvariant()
        $lowerRel = $relPath.ToLowerInvariant()

        $isBlocked = (-not $filePath.StartsWith($basePath, [System.StringComparison]::OrdinalIgnoreCase)) -or
                     ($blockedExts -contains $ext) -or
                     ($lowerRel -match '(^|\\)\.') -or
                     ($blockedSegments | Where-Object { $lowerRel.Contains($_) }).Count -gt 0

        if (-not $isBlocked -and (Test-Path $filePath -PathType Leaf)) {
            $bytes = [System.IO.File]::ReadAllBytes($filePath)
            $res.ContentType = switch ($ext) {
                ".html" { "text/html; charset=utf-8" }
                ".css"  { "text/css; charset=utf-8" }
                ".js"   { "application/javascript; charset=utf-8" }
                ".json" { "application/json; charset=utf-8" }
                ".png"  { "image/png" }
                ".jpg"  { "image/jpeg" }
                ".svg"  { "image/svg+xml" }
                ".pdf"  { "application/pdf" }
                default { "application/octet-stream" }
            }
            $res.ContentLength64 = $bytes.Length
            $res.OutputStream.Write($bytes, 0, $bytes.Length)
        } else {
            $res.StatusCode = 404
            $bytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
            $res.ContentLength64 = $bytes.Length
            $res.OutputStream.Write($bytes, 0, $bytes.Length)
        }
        $res.OutputStream.Close()
    }
} finally {
    $listener.Stop()
}
