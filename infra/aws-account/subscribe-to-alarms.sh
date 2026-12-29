#!/usr/bin/env bash
set -euo pipefail

region="us-east-1"
topic_name="go-game-players-dev-Alarms"
account_id="$(aws sts get-caller-identity --query Account --output text)"

read -r -p "Email address for alarms: " email_address
aws sns subscribe --region "${region}" \
  --topic-arn "arn:aws:sns:${region}:${account_id}:${topic_name}" \
  --protocol email --notification-endpoint "${email_address}" >/dev/null

echo "Open the email from AWS and select its link. No alarms arrive before that."
