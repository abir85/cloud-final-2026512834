const { CosmosClient } = require('@azure/cosmos');

let container;
function getContainer() {
  if (!container) {
    const client = new CosmosClient(process.env.CosmosDbConnection);
    container = client.database(process.env.COSMOS_DB).container(process.env.COSMOS_CONTAINER);
  }
  return container;
}

module.exports = { getContainer };
