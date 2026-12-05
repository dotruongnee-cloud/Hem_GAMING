param([switch]$Stop)

$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$runtimeDirectory = Join-Path $env:LOCALAPPDATA 'HEMGaming\cloudflare-tunnel'
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$logDirectory = Join-Path $runtimeDirectory $timestamp
$statePath = Join-Path $runtimeDirectory 'active.json'
$apiPort = 3001
$webPort = 3000
$startedProcesses = New-Object System.Collections.Generic.List[System.Diagnostics.Process]

function Assert-PortAvailable {
  param([int]$Port)

  $listener = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue |
    Select-Object -First 1
  if ($listener) {
    throw "Port $Port is already in use by process $($listener.OwningProcess). Stop that service before starting the tunnel."
  }
}

function Wait-ForHttp {
  param(
    [string]$Url,
    [System.Diagnostics.Process]$Process,
    [int]$TimeoutSeconds = 45
  )

  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    if ($Process.HasExited) {
      throw "Service exited before becoming ready: $Url"
    }
    try {
      $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3
      if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500) {
        return
      }
    } catch {
      Start-Sleep -Seconds 1
    }
  }
  throw "Service did not become ready within $TimeoutSeconds seconds: $Url"
}

function Wait-ForTunnelUrl {
  param(
    [System.Diagnostics.Process]$Process,
    [string]$StandardOutputPath,
    [string]$StandardErrorPath,
    [int]$TimeoutSeconds = 90
  )

  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    if ($Process.HasExited) {
      throw "cloudflared exited unexpectedly. Check logs in $logDirectory"
    }
    $output = ''
    if (Test-Path $StandardOutputPath) {
      $output += Get-Content $StandardOutputPath -Raw
    }
    if (Test-Path $StandardErrorPath) {
      $output += Get-Content $StandardErrorPath -Raw
    }
    $match = [regex]::Match($output, 'https://[a-z0-9-]+\.trycloudflare\.com')
    if ($match.Success) {
      return $match.Value
    }
    Start-Sleep -Seconds 1
  }
  throw "Timed out waiting for a Cloudflare quick tunnel URL. Check logs in $logDirectory"
}

function Start-HiddenProcess {
  param(
    [string]$FilePath,
    [string[]]$ArgumentList,
    [string]$WorkingDirectory,
    [string]$LogName
  )

  $process = Start-Process `
    -FilePath $FilePath `
    -ArgumentList $ArgumentList `
    -WorkingDirectory $WorkingDirectory `
    -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logDirectory "$LogName.out.log") `
    -RedirectStandardError (Join-Path $logDirectory "$LogName.err.log") `
    -PassThru
  $startedProcesses.Add($process)
  return $process
}

function Write-TunnelState {
  param(
    [string]$ApiUrl,
    [string]$WebUrl,
    [System.Diagnostics.Process]$ApiProcess,
    [System.Diagnostics.Process]$WebProcess,
    [System.Diagnostics.Process]$ApiTunnel,
    [System.Diagnostics.Process]$WebTunnel
  )

  $state = [ordered]@{
    apiUrl = $ApiUrl
    webUrl = $WebUrl
    apiProcessId = if ($ApiProcess) { $ApiProcess.Id } else { $null }
    webProcessId = if ($WebProcess) { $WebProcess.Id } else { $null }
    apiTunnelProcessId = if ($ApiTunnel) { $ApiTunnel.Id } else { $null }
    webTunnelProcessId = if ($WebTunnel) { $WebTunnel.Id } else { $null }
    logs = $logDirectory
    startedAt = (Get-Date).ToString('o')
  }
  $state | ConvertTo-Json | Set-Content -Path $statePath -Encoding UTF8
}

function Stop-StartedProcesses {
  for ($index = $startedProcesses.Count - 1; $index -ge 0; $index--) {
    $process = $startedProcesses[$index]
    if (-not $process.HasExited) {
      Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    }
  }
}

function Stop-PreviousTunnel {
  if (-not (Test-Path $statePath)) {
    return
  }

  $previous = Get-Content $statePath -Raw | ConvertFrom-Json
  $nodePath = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
  $cloudflaredPath = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Links\cloudflared.exe'
  $managedProcesses = @(
    @{ Id = $previous.apiProcessId; Executable = $nodePath; Pattern = 'server\.js' },
    @{ Id = $previous.webProcessId; Executable = $nodePath; Pattern = 'next.*start' },
    @{ Id = $previous.apiTunnelProcessId; Executable = $cloudflaredPath; Pattern = 'tunnel.*--url.*3001' },
    @{ Id = $previous.webTunnelProcessId; Executable = $cloudflaredPath; Pattern = 'tunnel.*--url.*3000' }
  )

  foreach ($managed in $managedProcesses) {
    if (-not $managed.Id -or -not $managed.Executable) {
      continue
    }
    $processInfo = Get-CimInstance Win32_Process -Filter "ProcessId = $($managed.Id)" -ErrorAction SilentlyContinue
    if ($processInfo -and
        $processInfo.ExecutablePath -eq $managed.Executable -and
        $processInfo.CommandLine -match $managed.Pattern) {
      Stop-Process -Id ([int]$managed.Id) -Force -ErrorAction SilentlyContinue
    }
  }

  Remove-Item -LiteralPath $statePath -Force
}

if ($Stop) {
  Stop-PreviousTunnel
  Write-Output 'Stopped the HEM Gaming tunnel processes tracked by this launcher.'
  return
}

try {
  New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
  Stop-PreviousTunnel
  Assert-PortAvailable -Port $apiPort
  Assert-PortAvailable -Port $webPort

  $nodeCommand = Get-Command node.exe -ErrorAction Stop
  $cloudflaredCommand = Get-Command cloudflared -ErrorAction SilentlyContinue
  if (-not $cloudflaredCommand) {
    $cloudflaredPath = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Links\cloudflared.exe'
    if (-not (Test-Path $cloudflaredPath)) {
      throw 'cloudflared is not installed. Install Cloudflare.cloudflared and run this script again.'
    }
  } else {
    $cloudflaredPath = $cloudflaredCommand.Source
  }

  if (-not $env:HEM_ADMIN_USERNAME -or -not $env:HEM_ADMIN_PASSWORD) {
    Write-Warning 'HEM_ADMIN_USERNAME/HEM_ADMIN_PASSWORD are not configured. The cashier login will remain disabled until these backend credentials are set.'
  }

  $env:PORT = [string]$apiPort
  $env:CORS_ORIGINS = "http://localhost:$webPort,http://127.0.0.1:$webPort,https://hemgaming.vercel.app"
  $apiProcess = Start-HiddenProcess `
    -FilePath $nodeCommand.Source `
    -ArgumentList @('server.js') `
    -WorkingDirectory $projectRoot `
    -LogName 'api'
  Wait-ForHttp -Url "http://127.0.0.1:$apiPort/health" -Process $apiProcess

  $apiTunnel = Start-HiddenProcess `
    -FilePath $cloudflaredPath `
    -ArgumentList @('tunnel', '--url', "http://127.0.0.1:$apiPort", '--no-autoupdate') `
    -WorkingDirectory $projectRoot `
    -LogName 'api-tunnel'
  $apiUrl = Wait-ForTunnelUrl `
    -Process $apiTunnel `
    -StandardOutputPath (Join-Path $logDirectory 'api-tunnel.out.log') `
    -StandardErrorPath (Join-Path $logDirectory 'api-tunnel.err.log')

  $env:NEXT_PUBLIC_HEM_API_ORIGIN = $apiUrl
  $localEnvPath = Join-Path $projectRoot '.env.local'
  $envLines = if (Test-Path $localEnvPath) { @(Get-Content $localEnvPath) } else { @() }
  $updatedEnvLines = New-Object System.Collections.Generic.List[string]
  $apiOriginUpdated = $false
  foreach ($line in $envLines) {
    if ($line -match '^\s*NEXT_PUBLIC_HEM_API_ORIGIN\s*=') {
      $updatedEnvLines.Add("NEXT_PUBLIC_HEM_API_ORIGIN=$apiUrl")
      $apiOriginUpdated = $true
    } else {
      $updatedEnvLines.Add($line)
    }
  }
  if (-not $apiOriginUpdated) {
    $updatedEnvLines.Add("NEXT_PUBLIC_HEM_API_ORIGIN=$apiUrl")
  }
  [System.IO.File]::WriteAllText(
    $localEnvPath,
    ($updatedEnvLines -join [Environment]::NewLine) + [Environment]::NewLine,
    (New-Object System.Text.UTF8Encoding($false))
  )

  Push-Location $projectRoot
  try {
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) {
      throw "Next.js build failed with exit code $LASTEXITCODE"
    }
  } finally {
    Pop-Location
  }

  $nextCli = Join-Path $projectRoot 'node_modules\next\dist\bin\next'
  $env:NODE_ENV = 'production'
  $webProcess = Start-HiddenProcess `
    -FilePath $nodeCommand.Source `
    -ArgumentList @($nextCli, 'start', '--hostname', '127.0.0.1', '--port', [string]$webPort) `
    -WorkingDirectory $projectRoot `
    -LogName 'web'
  Wait-ForHttp -Url "http://127.0.0.1:$webPort/" -Process $webProcess

  $webTunnel = Start-HiddenProcess `
    -FilePath $cloudflaredPath `
    -ArgumentList @('tunnel', '--url', "http://127.0.0.1:$webPort", '--no-autoupdate') `
    -WorkingDirectory $projectRoot `
    -LogName 'web-tunnel'
  $webUrl = Wait-ForTunnelUrl `
    -Process $webTunnel `
    -StandardOutputPath (Join-Path $logDirectory 'web-tunnel.out.log') `
    -StandardErrorPath (Join-Path $logDirectory 'web-tunnel.err.log')

  Stop-Process -Id $apiProcess.Id -Force
  Start-Sleep -Seconds 1
  $env:CORS_ORIGINS = "$webUrl,http://localhost:$webPort,http://127.0.0.1:$webPort,https://hemgaming.vercel.app"
  $apiProcess = Start-HiddenProcess `
    -FilePath $nodeCommand.Source `
    -ArgumentList @('server.js') `
    -WorkingDirectory $projectRoot `
    -LogName 'api'
  Wait-ForHttp -Url "http://127.0.0.1:$apiPort/health" -Process $apiProcess

  Write-TunnelState `
    -ApiUrl $apiUrl `
    -WebUrl $webUrl `
    -ApiProcess $apiProcess `
    -WebProcess $webProcess `
    -ApiTunnel $apiTunnel `
    -WebTunnel $webTunnel

  [pscustomobject]@{
    Website = $webUrl
    API = $apiUrl
    Admin = "$apiUrl/admin"
    Logs = $logDirectory
    State = $statePath
  } | Format-List
} catch {
  Stop-StartedProcesses
  throw
}
