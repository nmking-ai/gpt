#!/bin/sh
# Claim a single operation BEFORE contacting the provider. No account data is stored.
umask 077
unavailable() { printf '%s\n' UNAVAILABLE; exit 2; }
[ "$#" -ge 2 ] && [ "$#" -le 3 ] || unavailable
case $1 in gmail|googledrive|google_classroom) ;; *) unavailable ;; esac
case $2 in initial|reissue) ;; *) unavailable ;; esac

uuid() {
    case "$1" in *[!A-Fa-f0-9-]*|''|00000000-0000-0000-0000-000000000000) return 1 ;; esac
    [ "${#1}" -eq 36 ] &&
        printf '%s\n' "$1" | LC_ALL=C grep -Eq '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
}
normalize() { printf '%s' "$1" | LC_ALL=C tr 'A-F' 'a-f'; }
thread=${CODEX_THREAD_ID:-}
if [ "$#" -eq 3 ]; then
    uuid "$3" || unavailable
    if [ -n "$thread" ]; then
        uuid "$thread" && [ "$(normalize "$thread")" = "$(normalize "$3")" ] || unavailable
    fi
    thread=$3
fi
uuid "$thread" || unavailable
thread=$(normalize "$thread") || unavailable

case ${HOME:-} in /|''|[!/]*) unavailable ;; esac
[ -d "$HOME" ] && [ ! -L "$HOME" ] || unavailable
root=$HOME/.nmking-google-authorization-v1
mkdir -m 700 "$root" 2>/dev/null || [ -d "$root" ] || unavailable
[ ! -L "$root" ] || unavailable
owner=$(id -un 2>/dev/null) || unavailable
private=$(find "$root" -prune -type d -user "$owner" -perm 0700 -print 2>/dev/null) || unavailable
[ "$private" = "$root" ] || unavailable
marker=$root/$thread.$1.$2
[ ! -L "$marker" ] || unavailable
if [ ! -e "$marker" ]; then
    # noclobber does an exclusive create on regular files. The parent is private.
    if (set -C; : > "$marker") 2>/dev/null; then
        printf '%s\n' ISSUE_ONCE
        exit 0
    fi
fi
[ -f "$marker" ] && [ ! -L "$marker" ] && [ ! -s "$marker" ] || unavailable
printf '%s\n' ALREADY_USED
