#!/bin/bash
# names.sh: stops a release that uses a name that does not exist (it broke Florida on 2026-12-31)
cd /home/claude/wtest; rm -rf lint; mkdir lint; for r in AppalachianTrail PCT CDT FloridaTrail; do cp -r ../$r/src lint/$r; done
o=$(npx eslint lint --no-warn-ignored 2>&1 | awk '/^\//{f=$0} /no-undef|Parsing error/{print f": "$0}' | grep -v "__TILES__\|__ASSETS__"); [ -z "$o" ] && echo "names ok" || { echo "$o"; exit 1; }
