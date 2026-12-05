<#
  setup.ps1 - Validacao do ambiente (somente leitura, nao instala nada).
  Uso: powershell -ExecutionPolicy Bypass -File scripts\windows\setup.ps1
#>
$ErrorActionPreference = 'Continue'
$falhas = 0
function Ok($m)   { Write-Host "[OK]    $m" -ForegroundColor Green }
function Aviso($m){ Write-Host "[AVISO] $m" -ForegroundColor Yellow }
function Erro($m) { Write-Host "[ERRO]  $m" -ForegroundColor Red; $script:falhas++ }

Write-Host "== BertCruz3D - Validacao do ambiente ==" -ForegroundColor Cyan

$os = Get-CimInstance Win32_OperatingSystem
$build = [int]$os.BuildNumber
if ($build -ge 19044) { Ok "Windows build $build (compativel com WSL 2 e Docker Desktop)" } else { Erro "Windows build $build e antigo. Atualize o Windows." }
if ($os.OSArchitecture -match '64') { Ok "Arquitetura 64 bits" } else { Erro "Arquitetura nao suportada" }

$ram = [math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
if ($ram -ge 8) { Ok "RAM: $ram GB" } else { Aviso "RAM: $ram GB (recomendado 8 GB ou mais)" }

$livre = [math]::Round((Get-PSDrive C).Free / 1GB, 1)
if ($livre -ge 20) { Ok "Disco C: livre $livre GB" } else { Aviso "Disco C: livre $livre GB (recomendado 20 GB ou mais)" }

$hv = (Get-CimInstance Win32_ComputerSystem).HypervisorPresent
if ($hv) { Ok "Virtualizacao ativa (hypervisor presente)" } else { Erro "Virtualizacao desativada. Habilite na BIOS (nao alterado automaticamente)." }

if (Get-Command wsl -ErrorAction SilentlyContinue) {
  $lista = (wsl -l -v 2>&1 | Out-String) -replace "`0", ''
  if ($lista -match 'Ubuntu') { Ok "WSL 2 com Ubuntu encontrado" } else { Erro "Distribuicao Ubuntu nao encontrada no WSL" }
} else { Erro "WSL nao instalado" }

foreach ($t in 'docker', 'git', 'node', 'npm') {
  if (Get-Command $t -ErrorAction SilentlyContinue) { Ok "$t encontrado" } else { Erro "$t nao encontrado" }
}

if (Get-Command docker -ErrorAction SilentlyContinue) {
  $v = docker info --format '{{.ServerVersion}}' 2>$null
  if ($LASTEXITCODE -eq 0 -and $v) { Ok "Docker Engine em execucao (versao $v)" } else { Erro "Docker Desktop nao esta em execucao. Abra o Docker Desktop e tente novamente." }
  docker compose version *> $null
  if ($LASTEXITCODE -eq 0) { Ok "Docker Compose V2 disponivel" } else { Erro "Docker Compose V2 indisponivel" }
}

if (Get-Command node -ErrorAction SilentlyContinue) {
  $major = [int]((node -v) -replace '^v(\d+).*', '$1')
  if ($major -ge 20) { Ok "Node.js v$major (>= 20)" } else { Erro "Node.js v$major e antigo (necessario 20 ou superior)" }
}

foreach ($p in 3000, 54321, 54322, 54323, 54324) {
  if (Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue) { Aviso "Porta $p em uso (pode conflitar se nao for o proprio BertCruz3D)" } else { Ok "Porta $p livre" }
}

$bk = if ($env:BACKUP_HOST_DIR) { $env:BACKUP_HOST_DIR } else { 'C:\BertCruz3D\backups' }
if (Test-Path -LiteralPath $bk) { Ok "Pasta de backups existe: $bk" } else { Aviso "Pasta de backups ainda nao existe: $bk (sera criada na Etapa 8)" }

Write-Host ""
if ($falhas -eq 0) { Write-Host "Ambiente validado." -ForegroundColor Green; exit 0 }
else { Write-Host "$falhas problema(s) encontrado(s). Corrija antes de prosseguir." -ForegroundColor Red; exit 1 }
