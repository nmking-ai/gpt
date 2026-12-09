# Run with Windows PowerShell 5.1 or PowerShell 7 on Windows.
# Claim a single operation BEFORE contacting the provider. Store no account data.
$ErrorActionPreference = 'Stop'
function Unavailable { [Console]::WriteLine('UNAVAILABLE'); exit 2 }
function ValidThread([string] $value) {
    return ($value -cmatch '\A[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}\z' -and
        $value -ne '00000000-0000-0000-0000-000000000000')
}
function IsLink([System.IO.FileAttributes] $attrs) {
    return (($attrs -band [System.IO.FileAttributes]::ReparsePoint) -ne 0)
}
try {
    if ($args.Count -lt 2 -or $args.Count -gt 3) { Unavailable }
    $toolkit, $mode = $args[0], $args[1]
    if ($toolkit -cnotin @('gmail', 'googledrive', 'google_classroom') -or
        $mode -cnotin @('initial', 'reissue')) { Unavailable }
    $thread = $env:CODEX_THREAD_ID
    if ($args.Count -eq 3) {
        $explicit = $args[2]
        if (-not (ValidThread $explicit)) { Unavailable }
        if ($thread -and ((-not (ValidThread $thread)) -or $thread -ine $explicit)) { Unavailable }
        $thread = $explicit
    }
    if (-not (ValidThread $thread)) { Unavailable }
    $profileDir = $env:USERPROFILE
    if (-not $profileDir -or $profileDir -notmatch '\A[A-Za-z]:[\\/].+' -or
        -not [IO.Directory]::Exists($profileDir) -or
        (IsLink ([IO.File]::GetAttributes($profileDir)))) { Unavailable }
    $root = [IO.Path]::Combine($profileDir, '.nmking-google-authorization-v1')
    $ownerSid = [Security.Principal.WindowsIdentity]::GetCurrent().User
    if (-not [IO.Directory]::Exists($root)) {
        $perms = [System.Security.AccessControl.DirectorySecurity]::new()
        $perms.SetAccessRuleProtection($true, $false)
        $perms.SetOwner($ownerSid)
        $rule = [System.Security.AccessControl.FileSystemAccessRule]::new(
            $ownerSid, 'FullControl', 'ContainerInherit, ObjectInherit', 'None', 'Allow')
        $perms.AddAccessRule($rule)
        if ($PSVersionTable.PSEdition -eq 'Desktop') {
            [void][IO.Directory]::CreateDirectory($root, $perms)
        } else {
            [void][IO.FileSystemAclExtensions]::Create([IO.DirectoryInfo]$root, $perms)
        }
    }
    if (IsLink ([IO.File]::GetAttributes($root))) { Unavailable }
    $acl = Get-Acl -LiteralPath $root
    if (-not $acl.AreAccessRulesProtected -or
        $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $ownerSid.Value) { Unavailable }
    foreach ($entry in $acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) {
        if ($entry.AccessControlType -eq 'Allow' -and $entry.IdentityReference.Value -ne $ownerSid.Value) { Unavailable }
    }
    $marker = [IO.Path]::Combine($root, $thread.ToLowerInvariant() + '.' + $toolkit + '.' + $mode)
    try {
        $stream = [IO.File]::Open($marker, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::Read)
        $stream.Dispose()
        [Console]::WriteLine('ISSUE_ONCE')
        exit 0
    } catch [IO.IOException] {
        if (-not [IO.File]::Exists($marker) -or (IsLink ([IO.File]::GetAttributes($marker))) -or
            ([IO.FileInfo]$marker).Length -ne 0) { Unavailable }
        [Console]::WriteLine('ALREADY_USED')
    }
} catch { Unavailable }
