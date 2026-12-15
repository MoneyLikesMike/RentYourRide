#!/usr/bin/env bash
# AWS profile selection for the deploy and sync scripts. Source it, then call:
#
#   ryr_aws_profile dev      # dev/bedev/fedev scripts
#   ryr_aws_profile prod     # production scripts
#
# Why: an exported AWS_PROFILE left in a shell used to be picked up by every script (`${AWS_PROFILE:-dev}`), so a
# dev deploy could run against prod. These scripts now IGNORE the ambient AWS_PROFILE / AWS_DEFAULT_PROFILE.
#
#   dev   uses RYR_AWS_PROFILE, default "dev"; refuses a prod profile.
#   prod  needs RYR_AWS_PROFILE=ryr-prod on the command line (no default), so prod is always a deliberate choice.
#
# Pass the profile per command, never `export` it in your shell:
#   RYR_AWS_PROFILE=ryr-prod bash scripts/deploy-admin-prod.sh
#   aws sts get-caller-identity --profile dev
# The profile is exported only inside the script's own process (for the aws calls it makes), never into your shell.

ryr_aws_profile() {
  local kind="${1:-}" profile
  case "$kind" in
    dev)
      profile="${RYR_AWS_PROFILE:-dev}"
      case "$profile" in
        *prod*) echo "This is a dev script but RYR_AWS_PROFILE=$profile. Refusing." >&2; exit 1 ;;
      esac
      ;;
    prod)
      profile="${RYR_AWS_PROFILE:-}"
      if [ -z "$profile" ]; then
        echo "This is a PRODUCTION script. Pass the profile explicitly: RYR_AWS_PROFILE=ryr-prod bash $0 ..." >&2
        exit 1
      fi
      case "$profile" in
        *prod*) ;;
        *) echo "This is a production script but RYR_AWS_PROFILE=$profile is not a prod profile. Refusing." >&2; exit 1 ;;
      esac
      ;;
    *) echo "ryr_aws_profile: expected 'dev' or 'prod', got '$kind'" >&2; exit 1 ;;
  esac
  unset AWS_DEFAULT_PROFILE
  export RYR_AWS_PROFILE="$profile" AWS_PROFILE="$profile"
}
