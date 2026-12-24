#!/bin/bash
# PreToolUse (Bash): refuse shell commands that write into closet-agent/database/ (the user's real data, no git
# history). Reads stay allowed: evals read database/outfit_eval/ and the photos, verify.sh copies database/ out.
# Exit 2 = blocked; Claude sees the reason. The Edit(**/closet-agent/database/**) deny rule covers Edit/Write.
#
# Blocked when a part of the command (split on ; && || | and newlines) names a database path and:
#   - redirects into it (> >> tee), or edits in place (sed -i, perl -i)
#   - is rm mv touch mkdir rmdir chmod chown ln truncate unlink shred on it
#   - is cp / rsync / install with a database path as the LAST argument (the destination)
#   - is find with -delete or -exec, or sqlite3 without -readonly
#   - is git clean -x/-X (database/ is git-ignored, so that would delete it)
# After `cd …/database` (or when the shell is already in there), relative paths count as database paths too.
# Asks when inline Python or Node code names a database path and writes something: it may be writing elsewhere.
# It reads only the command text: a script file that writes there by itself is not caught.
in=$(cat)
cmd=$(jq -r '.tool_input.command // empty' <<<"$in")
cwd=$(jq -r '.cwd // empty' <<<"$in")
[ -z "$cmd" ] && exit 0

DB='(^|[[:space:]/"'"'"'=])database(/|$|[[:space:]"'"'"'])' # a path whose folder is "database"
block() {
  echo "Blocked: this command would write into closet-agent/database/ (the user's real data): $1" >&2
  echo "Work on a copy or fake data. If the user asked for this change, back up first and ask them to run it." >&2
  exit 2
}

# git clean -x / -X deletes ignored files, and database/ is ignored.
echo "$cmd" | grep -Eq 'git([[:space:]]+-C[[:space:]]+[^[:space:]]+)?[[:space:]]+clean[[:space:]][^;&|]*-[a-zA-Z]*[xX]' &&
  block "git clean -x"

in_db=0 # 1 = the shell is inside database/, so a relative path is a database path
case "$cwd/" in */closet-agent/database/*) in_db=1 ;; esac

# Split into simple commands and check each one.
while IFS= read -r seg; do
  read -ra w <<<"${seg//[()]/ }"
  if [ "${w[0]:-}" = cd ]; then
    to=${w[1]:-}
    if echo " $to" | grep -Eq "$DB"; then
      in_db=1
    else
      case "$to" in "" | /* | ..* | -* | *'$'* | '~'*) in_db=0 ;; esac # anything else is a subfolder: no change
    fi
    continue
  fi
  if [ $in_db = 1 ]; then # write relative paths as database/<path>, so the checks below see them
    read -ra w <<<"$(echo "${seg//[()]/ }" | sed -E 's#(>>?)[[:space:]]*([^/&>~$[:space:]])#\1 database/\2#g')"
    for n in "${!w[@]}"; do
      [ "$n" = 0 ] && continue
      t=${w[$n]//[\"\']/}
      case "$t" in "" | /* | -* | '~'* | '$'* | *'>'* | *'<'* | '&'* | database/*) ;; *) w[$n]="database/$t" ;; esac
    done
    seg="${w[*]}"
  fi
  echo "$seg" | grep -Eq "$DB" || continue
  # redirect or tee into a database path
  echo "$seg" | grep -Eq '>>?[[:space:]]*["'"'"']?[^[:space:]]*database(/|$|[[:space:]"'"'"'])' && block "redirect: $seg"
  read -ra w <<<"$seg"
  # skip leading VAR=value, sudo, env, command
  i=0
  while [ $i -lt ${#w[@]} ] && { [[ ${w[$i]} == *=* ]] || [[ ${w[$i]} =~ ^(sudo|env|command|exec|xargs)$ ]]; }; do
    i=$((i + 1))
  done
  prog=${w[$i]##*/}
  last=${w[${#w[@]} - 1]}
  case "$prog" in
    rm | mv | touch | mkdir | rmdir | chmod | chown | ln | truncate | unlink | shred) block "$seg" ;;
    tee) block "$seg" ;;
    cp | rsync | install | ditto)
      echo " $last" | grep -Eq "$DB" && block "$seg" ;;
    sed | perl | gsed)
      echo "$seg" | grep -Eq '[[:space:]]-[a-zA-Z]*i' && block "$seg" ;;
    find)
      echo "$seg" | grep -Eq '[[:space:]]-(delete|exec|execdir|ok)([[:space:]]|$)' && block "$seg" ;;
    sqlite3)
      echo "$seg" | grep -q -- '-readonly' || block "$seg (use sqlite3 -readonly)" ;;
  esac
done < <(printf '%s\n' "$cmd" | sed -E 's/(\&\&|\|\||;|\|)/\n/g')

# Inline Python or Node code that names a database path (or runs inside the folder) and writes something.
WRITES='open\([^)]*,[[:space:]]*(mode=)?["'"'"'](w|a|x|r\+)|write_(text|bytes)|(write|append)File|createWriteStream|os\.(remove|unlink|rename|replace)|shutil\.(rmtree|move|copy)|\.unlink\(|(unlink|rm|rename)Sync\(|(insert|replace)[[:space:]]+into|update[[:space:]]+[a-z_]+[[:space:]]+set|delete[[:space:]]+from|(drop|alter)[[:space:]]+table'
if { [ $in_db = 1 ] || grep -Eq "$DB" <<<"$cmd"; } &&
  grep -Eq '(^|[;&|/[:space:]])(python3?|node)([[:space:]]|$)' <<<"$cmd" && grep -Eiq "$WRITES" <<<"$cmd"; then
  jq -n '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: "protect-database.sh: this code names closet-agent/database/ (your real data) and writes something. Check that it writes somewhere else."}}'
fi
exit 0
