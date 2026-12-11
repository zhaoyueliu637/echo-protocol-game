# 构建：把 src/*.js 按文件名顺序拼接，注入 src/template.html，输出 index.html
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$src = Join-Path $root 'src'
$parts = Get-ChildItem -Path $src -Filter '*.js' | Sort-Object Name | ForEach-Object {
  "// ===== $($_.Name) =====`n" + [System.IO.File]::ReadAllText($_.FullName, [System.Text.Encoding]::UTF8)
}
$code = $parts -join "`n"
$tpl = [System.IO.File]::ReadAllText((Join-Path $src 'template.html'), [System.Text.Encoding]::UTF8)
$out = $tpl.Replace('/*__GAME_SOURCE__*/', $code)
$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText((Join-Path $root 'index.html'), $out, $utf8)
Write-Host ("built index.html  ({0:N0} KB)" -f ((Get-Item (Join-Path $root 'index.html')).Length / 1KB))
