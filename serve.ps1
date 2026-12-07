# Hardened local development static server (localhost-only, traversal-safe)
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:8765/")
$listener.Start()
Write-Host "Local dev server running on http://127.0.0.1:8765"

$basePath = [System.IO.Path]::GetFullPath($PSScriptRoot)
if (-not $basePath.EndsWith([System.IO.Path]::DirectorySeparatorChar)) {
    $basePath += [System.IO.Path]::DirectorySeparatorChar
}

$mimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".png"  = "image/png"
    ".jpg"  = "image/jpeg"
    ".svg"  = "image/svg+xml"
    ".pdf"  = "application/pdf"
    ".ttf"  = "font/ttf"
    ".woff" = "font/woff"
    ".woff2"= "font/woff2"
    ".ico"  = "image/x-icon"
}

$blockedExts = @(".py", ".ps1", ".patch", ".rules", ".xls", ".xlsx", ".csv", ".env", ".bak", ".bak2", ".pyc")
$blockedSegments = @(".git", ".vscode", "__pycache__", "scratch", "excel data")

while ($listener.IsListening) {
    $context = $listener.GetContext()
    $request = $context.Request
    $response = $context.Response

    $response.Headers["X-Content-Type-Options"] = "nosniff"
    $response.Headers["X-Frame-Options"] = "SAMEORIGIN"
    $response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    $response.Headers["Cache-Control"] = "no-store"

    $localPath = $request.Url.LocalPath
    if ($localPath -eq "/") { $localPath = "/index.html" }

    $relPath = $localPath.TrimStart("/").Replace("/", [System.IO.Path]::DirectorySeparatorChar)
    $resolvedPath = [System.IO.Path]::GetFullPath((Join-Path $basePath $relPath))
    $ext = [System.IO.Path]::GetExtension($resolvedPath).ToLowerInvariant()
    $lowerRel = $relPath.ToLowerInvariant()

    $isBlocked = (-not $resolvedPath.StartsWith($basePath, [System.StringComparison]::OrdinalIgnoreCase)) -or
                 ($blockedExts -contains $ext) -or
                 ($lowerRel -match '(^|\\)\.') -or
                 ($blockedSegments | Where-Object { $lowerRel.Contains($_) }).Count -gt 0

    if ($isBlocked -or -not (Test-Path $resolvedPath -PathType Leaf)) {
        $response.StatusCode = 404
        $msg = [System.Text.Encoding]::UTF8.GetBytes("Not Found")
        $response.ContentLength64 = $msg.Length
        $response.OutputStream.Write($msg, 0, $msg.Length)
    } else {
        $content = [System.IO.File]::ReadAllBytes($resolvedPath)
        $response.ContentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }
        $response.ContentLength64 = $content.Length
        $response.OutputStream.Write($content, 0, $content.Length)
    }

    $response.Close()
}
