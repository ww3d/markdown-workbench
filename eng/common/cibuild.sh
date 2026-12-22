#!/usr/bin/env bash

# The gate for an unattended run: restore, check, coverage and package, with --ci. No integration run: it
# needs a display. The counterpart of CIBuild.cmd.

source="${BASH_SOURCE[0]}"
while [[ -h "$source" ]]; do
  scriptroot="$( cd -P "$( dirname "$source" )" && pwd )"
  source="$(readlink "$source")"
  [[ $source != /* ]] && source="$scriptroot/$source"
done
scriptroot="$( cd -P "$( dirname "$source" )" && pwd )"

exec "$scriptroot/build.sh" --restore --check --coverage --pack --ci "$@"
