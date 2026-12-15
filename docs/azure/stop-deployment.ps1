# Runbook for Azure Automation (#732): deletes the AI model deployment so that
# nothing more can be spent on it. Started by the budget's action group when
# the month's cost passes the budget. goodtribes.org then sends every call to
# Claude (an Azure error always falls back), so nothing stops working.
#
# The Automation account's system-assigned identity needs the role
# "Cognitive Services Contributor" on the AI resource (setup-budget.sh gives it).
param([object]$WebhookData)

$ErrorActionPreference = "Stop"
$rg = Get-AutomationVariable -Name "GT_AI_RESOURCE_GROUP"
$account = Get-AutomationVariable -Name "GT_AI_ACCOUNT"
$deployment = Get-AutomationVariable -Name "GT_AI_DEPLOYMENT"

Connect-AzAccount -Identity | Out-Null
Write-Output "Budget passed: deleting deployment $deployment in $account ($rg)."
Remove-AzCognitiveServicesAccountDeployment -ResourceGroupName $rg -AccountName $account -Name $deployment -Force
Write-Output "Deleted. goodtribes.org now uses Claude for these tasks."
