# 构建并发布到你自己的服务器：powershell -ExecutionPolicy Bypass -File deploy.ps1
# 服务器地址等信息放在 deploy.config.ps1（已被 .gitignore 忽略，不会上传），
# 首次使用请复制 deploy.config.example.ps1 为 deploy.config.ps1 并填写。
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$cfg = Join-Path $root 'deploy.config.ps1'
if (-not (Test-Path $cfg)) { Write-Error "缺少 deploy.config.ps1：请复制 deploy.config.example.ps1 并填写服务器信息"; exit 1 }
. $cfg
& powershell -ExecutionPolicy Bypass -File (Join-Path $root 'build.ps1')
scp -i $SshKey "$root\index.html" "${Server}:$RemoteDir/public/index.html"
scp -i $SshKey "$root\server\server.js" "$root\server\package.json" "${Server}:$RemoteDir/"
ssh -i $SshKey $Server "cd $RemoteDir && npm install --omit=dev --no-audit --no-fund $NpmArgs >/dev/null && pm2 restart $Pm2Name >/dev/null && echo deployed"
