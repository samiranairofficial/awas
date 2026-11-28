#!/bin/sh
# Team status: shows what changed in the shared plan files on any branch that
# your branch does not have yet. This is how each side sees the other side's
# updates, including work that is pushed but not merged.
#
# Run from anywhere in the repo:   sh scripts/team-status.sh
# It only reads. It never changes your files or your branch.

top=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "Run this inside the awas repo."; exit 1; }
cd "$top" || exit 1

FILES="docs/SPEC.md docs/CONTRACT.md docs/progress/web.md docs/progress/citizen-app.md"
MAX_LINES=${MAX_LINES:-150}

if GIT_TERMINAL_PROMPT=0 git fetch --quiet --prune origin 2>/dev/null; then
  echo "Fetched the latest from GitHub."
else
  echo "Could not fetch from GitHub from here (the git command is not signed in, or you are offline)."
  echo "Press 'Fetch origin' in GitHub Desktop, then run this again. Showing what was fetched last time."
fi
echo "Your branch: $(git branch --show-current)"

changed=0
for f in $FILES; do
  echo
  echo "== $f"
  on_any_branch=0
  seen=""
  for ref in $(git for-each-ref --sort=-committerdate --format='%(refname)' refs/remotes/origin refs/heads); do
    case "$ref" in */HEAD) continue ;; esac
    last=$(git log -1 --format=%H "$ref" -- "$f" 2>/dev/null)
    [ -z "$last" ] && continue
    on_any_branch=1
    # Already part of your branch: nothing new here.
    git merge-base --is-ancestor "$last" HEAD 2>/dev/null && continue
    # The same change seen through another branch name: show it once.
    case " $seen " in *" $last "*) continue ;; esac
    seen="$seen $last"
    changed=1
    name=${ref#refs/heads/}
    name=${name#refs/remotes/}
    git log -1 --date=format:'%Y-%m-%d %H:%M' \
      --format="   NEW on branch $name: %cd, %an, \"%s\"" "$last"
    base=$(git merge-base HEAD "$last" 2>/dev/null)
    [ -z "$base" ] && base=HEAD
    echo "   Lines starting with + were added there. Lines starting with - were removed there."
    git --no-pager diff --no-color "$base" "$last" -- "$f" | sed -n "5,${MAX_LINES}p"
    echo "   Whole file:  git show $name:$f"
  done
  if [ "$on_any_branch" -eq 0 ]; then
    echo "   Not on any branch yet."
  elif [ -z "$seen" ]; then
    echo "   Nothing new. Your branch has the latest."
  fi
done

echo
if [ "$changed" -eq 1 ]; then
  echo "There are updates above that your branch does not have."
  echo "Changes already on main come in when you bring main into your branch."
  echo "Changes on the other side's own branch arrive when their pull request is merged. Read them now with the 'git show' line."
else
  echo "You are up to date with every branch this computer knows about."
fi
