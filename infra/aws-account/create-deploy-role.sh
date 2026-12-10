#!/usr/bin/env bash
set -euo pipefail

role_name="github-go-game-players"
repository="pstephenwille/go-game-players"
directory="$(dirname "${BASH_SOURCE[0]}")"
account_id="$(aws sts get-caller-identity --query Account --output text)"

with_account_id() {
  sed "s/ACCOUNT_ID/${account_id}/g" "${directory}/$1"
}

trust="$(with_account_id deploy-role-trust.json)"
policy="$(with_account_id deploy-role-policy.json)"

if aws iam get-role --role-name "${role_name}" >/dev/null 2>&1; then
  aws iam update-assume-role-policy --role-name "${role_name}" --policy-document "${trust}"
else
  aws iam create-role --role-name "${role_name}" --assume-role-policy-document "${trust}" >/dev/null
fi
aws iam put-role-policy --role-name "${role_name}" --policy-name deploy --policy-document "${policy}"

gh api --method PUT "repos/${repository}/environments/dev" >/dev/null
gh variable set AWS_DEPLOY_ROLE_ARN --repo "${repository}" --env dev \
  --body "arn:aws:iam::${account_id}:role/${role_name}"

echo "${role_name} is ready, and GitHub's dev environment points to it."
