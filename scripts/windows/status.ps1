# status.ps1 - Estado dos servicos.
Set-Location (Resolve-Path "$PSScriptRoot\..\..")
docker ps --filter "name=bertcruz3d" --format "table {{.Names}}`t{{.Status}}`t{{.Ports}}"
foreach ($u in 'http://localhost:3000','http://127.0.0.1:54321/auth/v1/health','http://127.0.0.1:54323') {
  try { $c = (Invoke-WebRequest $u -UseBasicParsing -TimeoutSec 3).StatusCode } catch { $c = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 'sem resposta' } }
  Write-Host "$u -> $c"
}
