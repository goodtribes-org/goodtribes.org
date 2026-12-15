#!/usr/bin/env bash
# Lager 3 för Azure-AI:n (#732): budget, varningar och automatisk avstängning.
# Kör INTE förrän Niklas har sagt att Azure ska användas (se README.md).
#
# Kräver: az CLI inloggad på rätt konto (az login), resursen och modellens
# driftsättning finns redan, och kontot är ägare på prenumerationen.
set -euo pipefail

: "${SUBSCRIPTION_ID:?sätt SUBSCRIPTION_ID}"
: "${RESOURCE_GROUP:?sätt RESOURCE_GROUP (där AI-resursen ligger)}"
: "${AI_ACCOUNT:?sätt AI_ACCOUNT (namnet på Azure OpenAI/AI Services-resursen)}"
: "${AI_DEPLOYMENT:?sätt AI_DEPLOYMENT (modellens driftsättning)}"
: "${ALERT_EMAIL:?sätt ALERT_EMAIL (vem som får varningarna)}"
LOCATION="${LOCATION:-swedencentral}"
# I fakturans valuta (SEK). Lite över appens eget tak (150 USD), så att appen
# stoppar först och det här bara är sista skyddet.
MONTHLY_BUDGET="${MONTHLY_BUDGET:-1700}"
AUTOMATION="${AUTOMATION:-gt-ai-budget-stop}"
ACTION_GROUP="${ACTION_GROUP:-gt-ai-budget}"
BUDGET="${BUDGET:-gt-ai-monthly}"
HERE="$(cd "$(dirname "$0")" && pwd)"

az account set --subscription "$SUBSCRIPTION_ID"
AI_ID=$(az cognitiveservices account show -g "$RESOURCE_GROUP" -n "$AI_ACCOUNT" --query id -o tsv)

echo "1/4 Automation-konto med egen identitet"
az automation account create -g "$RESOURCE_GROUP" -n "$AUTOMATION" -l "$LOCATION" --sku Free >/dev/null
az resource update -g "$RESOURCE_GROUP" -n "$AUTOMATION" --resource-type Microsoft.Automation/automationAccounts --set identity.type=SystemAssigned >/dev/null
PRINCIPAL=$(az resource show -g "$RESOURCE_GROUP" -n "$AUTOMATION" --resource-type Microsoft.Automation/automationAccounts --query identity.principalId -o tsv)
az role assignment create --assignee-object-id "$PRINCIPAL" --assignee-principal-type ServicePrincipal \
  --role "Cognitive Services Contributor" --scope "$AI_ID" >/dev/null
for v in "GT_AI_RESOURCE_GROUP=$RESOURCE_GROUP" "GT_AI_ACCOUNT=$AI_ACCOUNT" "GT_AI_DEPLOYMENT=$AI_DEPLOYMENT"; do
  az automation variable create -g "$RESOURCE_GROUP" --automation-account-name "$AUTOMATION" \
    -n "${v%%=*}" --value "\"${v#*=}\"" --encrypted false >/dev/null 2>&1 || \
  az automation variable update -g "$RESOURCE_GROUP" --automation-account-name "$AUTOMATION" \
    -n "${v%%=*}" --value "\"${v#*=}\"" >/dev/null
done

echo "2/4 Runbook som tar bort driftsättningen"
az automation runbook create -g "$RESOURCE_GROUP" --automation-account-name "$AUTOMATION" \
  -n stop-ai-deployment --type PowerShell >/dev/null
az automation runbook replace-content -g "$RESOURCE_GROUP" --automation-account-name "$AUTOMATION" \
  -n stop-ai-deployment --content @"$HERE/stop-deployment.ps1" >/dev/null
az automation runbook publish -g "$RESOURCE_GROUP" --automation-account-name "$AUTOMATION" -n stop-ai-deployment >/dev/null
EXPIRY=$(date -u -d "+2 years" +%Y-%m-%dT%H:%M:%SZ)
AUTOMATION_URL="https://management.azure.com/subscriptions/$SUBSCRIPTION_ID/resourceGroups/$RESOURCE_GROUP/providers/Microsoft.Automation/automationAccounts/$AUTOMATION"
# Webhookens adress innehåller dess hemlighet och visas bara här, en gång.
WEBHOOK_URI=$(az rest --method post --url "$AUTOMATION_URL/webhooks/generateUri?api-version=2015-10-31" -o tsv)
az rest --method put --url "$AUTOMATION_URL/webhooks/budget-stop?api-version=2015-10-31" \
  --body "{\"name\":\"budget-stop\",\"properties\":{\"isEnabled\":true,\"expiryTime\":\"$EXPIRY\",\"runbook\":{\"name\":\"stop-ai-deployment\"},\"uri\":\"$WEBHOOK_URI\"}}" >/dev/null

echo "3/4 Åtgärdsgrupp: e-post och runbooken"
az monitor action-group create -g "$RESOURCE_GROUP" -n "$ACTION_GROUP" --short-name gtaibudget \
  --action email budget-mail "$ALERT_EMAIL" \
  --action webhook stop-deployment "$WEBHOOK_URI" >/dev/null
AG_ID=$(az monitor action-group show -g "$RESOURCE_GROUP" -n "$ACTION_GROUP" --query id -o tsv)

echo "4/4 Månadsbudget på prenumerationen"
START=$(date -u +%Y-%m-01)
BODY=$(mktemp)
cat > "$BODY" <<JSON
{
  "properties": {
    "category": "Cost",
    "amount": $MONTHLY_BUDGET,
    "timeGrain": "Monthly",
    "timePeriod": { "startDate": "${START}T00:00:00Z", "endDate": "2027-12-15T00:00:00Z" },
    "notifications": {
      "actual50": { "enabled": true, "operator": "GreaterThanOrEqualTo", "threshold": 50, "thresholdType": "Actual", "contactEmails": ["$ALERT_EMAIL"] },
      "forecast100": { "enabled": true, "operator": "GreaterThanOrEqualTo", "threshold": 100, "thresholdType": "Forecasted", "contactEmails": ["$ALERT_EMAIL"] },
      "actual100": { "enabled": true, "operator": "GreaterThanOrEqualTo", "threshold": 100, "thresholdType": "Actual", "contactEmails": ["$ALERT_EMAIL"], "contactGroups": ["$AG_ID"] }
    }
  }
}
JSON
az rest --method put \
  --url "https://management.azure.com/subscriptions/$SUBSCRIPTION_ID/providers/Microsoft.Consumption/budgets/$BUDGET?api-version=2023-05-01" \
  --body @"$BODY" >/dev/null
rm -f "$BODY"
echo "Klart: budget $MONTHLY_BUDGET kr/månad. Vid 100 % tas $AI_DEPLOYMENT bort automatiskt."
