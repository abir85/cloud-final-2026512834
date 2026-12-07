#!/usr/bin/env bash
# Run in Azure Cloud Shell (Bash). Fill the variables first. Run it block by block, not blindly.
# This script contains NO secrets; it reads keys from Azure at run time. Do not paste its output into the repo.

# ---------- 1. FILL THESE IN (names of your existing lab resources) ----------
RG="<resource-group>"
HUB="<iot-hub-name>"
STORAGE="<storage-account-name>"
ARCHIVE_CONTAINER="<blob-container-for-raw-messages>"
FUNCAPP="<function-app-name>"
COSMOS_ACCOUNT="<cosmos-account-name>"
COSMOS_DB="<cosmos-database-name>"
COSMOS_CONTAINER="<cosmos-container-name>"
SIGNALR="<signalr-name>"
EMAIL="<your-email>"
DASHBOARD_ORIGIN="*"   # later replace with your real dashboard origin if you host it

DEVICE_ID="s09-2026512834"
TAGS="course=cloud-final scenario=S09"

# ---------- 2. Register the device ----------
az iot hub device-identity create --hub-name "$HUB" --device-id "$DEVICE_ID"
# Generate a SAS token for Wokwi (valid 30 days). Put it ONLY into Wokwi's secrets.h, never into the repo.
az iot hub generate-sas-token --hub-name "$HUB" --device-id "$DEVICE_ID" --duration 2592000 --query sas -o tsv

# ---------- 3. Routes: archive to Blob + keep built-in events endpoint ----------
STORAGE_CS=$(az storage account show-connection-string -g "$RG" -n "$STORAGE" --query connectionString -o tsv)
az iot hub routing-endpoint create -g "$RG" --hub-name "$HUB" \
  --endpoint-name blob-archive --endpoint-type azurestoragecontainer \
  --endpoint-resource-group "$RG" --endpoint-subscription-id "$(az account show --query id -o tsv)" \
  --connection-string "$STORAGE_CS" --container-name "$ARCHIVE_CONTAINER" \
  --encoding json
az iot hub route create -g "$RG" --hub-name "$HUB" --route-name archive-raw \
  --source-type DeviceMessages --endpoint-name blob-archive --enabled true
az iot hub route create -g "$RG" --hub-name "$HUB" --route-name to-events \
  --source-type DeviceMessages --endpoint-name events --enabled true
# NOTE: if a fallback route already sends to "events", the second route may be redundant. Check Message routing in the portal.

# ---------- 4. Function App settings and CORS ----------
EH_CS=$(az iot hub connection-string show --hub-name "$HUB" --default-eventhub --query connectionString -o tsv)
COSMOS_CS=$(az cosmosdb keys list -g "$RG" -n "$COSMOS_ACCOUNT" --type connection-strings --query "connectionStrings[0].connectionString" -o tsv)
SIGNALR_CS=$(az signalr key list -g "$RG" -n "$SIGNALR" --query primaryConnectionString -o tsv)
EH_NAME=$(az iot hub show -n "$HUB" --query properties.eventHubEndpoints.events.path -o tsv)

az functionapp config appsettings set -g "$RG" -n "$FUNCAPP" --settings \
  "IoTHubEventHubConnection=$EH_CS" \
  "IOTHUB_EVENTHUB_NAME=$EH_NAME" \
  "CosmosDbConnection=$COSMOS_CS" \
  "COSMOS_DB=$COSMOS_DB" \
  "COSMOS_CONTAINER=$COSMOS_CONTAINER" \
  "AzureSignalRConnectionString=$SIGNALR_CS" \
  "DEVICE_ID=$DEVICE_ID" > /dev/null
az functionapp cors add -g "$RG" -n "$FUNCAPP" --allowed-origins "$DASHBOARD_ORIGIN"
az signalr cors add -g "$RG" -n "$SIGNALR" --allowed-origins "$DASHBOARD_ORIGIN"
az signalr update -g "$RG" -n "$SIGNALR" --service-mode Serverless

# ---------- 5. Silent-device alert (no telemetry for 15 minutes) ----------
az monitor action-group create -g "$RG" -n ag-s09-email --short-name s09mail \
  --action email me "$EMAIL" --tags $TAGS
HUB_ID=$(az iot hub show -n "$HUB" --query id -o tsv)
AG_ID=$(az monitor action-group show -g "$RG" -n ag-s09-email --query id -o tsv)
az monitor metrics alert create -g "$RG" -n alert-s09-silent-15min \
  --scopes "$HUB_ID" \
  --condition "total d2c.telemetry.ingress.success < 1" \
  --window-size 15m --evaluation-frequency 5m \
  --description "S09: no telemetry for 15 minutes" \
  --action "$AG_ID" --tags $TAGS

# ---------- 6. Tag every resource of the project ----------
for NAME_TYPE in \
  "$HUB_ID" \
  "$(az storage account show -g "$RG" -n "$STORAGE" --query id -o tsv)" \
  "$(az cosmosdb show -g "$RG" -n "$COSMOS_ACCOUNT" --query id -o tsv)" \
  "$(az functionapp show -g "$RG" -n "$FUNCAPP" --query id -o tsv)" \
  "$(az signalr show -g "$RG" -n "$SIGNALR" --query id -o tsv)"; do
  az tag update --resource-id "$NAME_TYPE" --operation merge --tags $TAGS > /dev/null
done
echo "Done. Still manual in the portal: Logic App, Event Grid subscription + filter, budget alert."
