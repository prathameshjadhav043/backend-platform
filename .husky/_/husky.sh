#!/usr/bin/env sh
# husky helper — sourced by hook scripts
if [ -z "$husky_skip_init" ]; then
  debug () {
    if [ "$*" = "on" ]; then set -x
    else set +x
    fi
  }

  readonly hook_name="$(basename -- "$0")"
  hook_dir="$(dirname -- "$0")"
  husky_skip_init=1
  export husky_skip_init
  sh -e "$hook_dir/$hook_name" "$@"
  exitCode="$?"

  if [ $exitCode != 0 ]; then
    echo "husky - $hook_name hook exited with code $exitCode (error)"
  fi

  if [ $exitCode = 127 ]; then
    echo "husky - command not found in PATH=$PATH"
  fi

  exit $exitCode
fi
