param([Parameter(Position=0)][string]$Toolkit, [Parameter(Position=1)][string]$Mode)
$ErrorActionPreference = 'Stop'
try {
    if ($args.Count -ne 0 -or -not $env:CODEX_MCP_NODE_PATH -or
        -not (Test-Path -LiteralPath $env:CODEX_MCP_NODE_PATH -PathType Leaf)) {
        'UNAVAILABLE'; return
    }
    if ($PSBoundParameters.ContainsKey('Mode')) {
        & $env:CODEX_MCP_NODE_PATH (Join-Path $PSScriptRoot 'native-login.mjs') $Toolkit $Mode
    } else {
        & $env:CODEX_MCP_NODE_PATH (Join-Path $PSScriptRoot 'native-login.mjs') $Toolkit
    }
} catch { 'UNAVAILABLE' }
