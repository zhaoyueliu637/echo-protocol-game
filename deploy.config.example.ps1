# 复制为 deploy.config.ps1 后填写（deploy.config.ps1 不会被提交）
$Server    = 'root@your-server-ip'                 # SSH 登录地址
$SshKey    = "$env:USERPROFILE\.ssh\id_ed25519"     # SSH 私钥路径
$RemoteDir = '/opt/echo-protocol'                  # 服务器上的项目目录（需含 public/ 子目录）
$Pm2Name   = 'echo-protocol'                       # pm2 进程名
$NpmArgs   = ''                                    # 例如国内镜像：'--registry=https://registry.npmmirror.com'
