const assert = require('node:assert/strict');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');

function responseContract(specification) {
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);
  const cache = new Map();
  return (method, route, response) => {
    const key = `${method} ${route} ${response.status}`;
    if (!cache.has(key)) {
      const schema = specification.paths[route]?.[method]?.responses[response.status]?.content?.['application/json']?.schema;
      assert(schema, `Undocumented ${key}`);
      cache.set(key, ajv.compile({ ...schema, components: specification.components }));
    }
    const validate = cache.get(key);
    assert(validate(response.body), `${key}: ${JSON.stringify(validate.errors)}`);
  };
}

async function withoutConnections(action) {
  const pg = require('pg');
  const { Server } = require('node:net');
  const originals = [pg.Pool.prototype.connect, pg.Client.prototype.connect, Server.prototype.listen];
  const forbidden = () => { throw new Error('OpenAPI export attempted to connect or listen'); };
  pg.Pool.prototype.connect = pg.Client.prototype.connect = Server.prototype.listen = forbidden;
  try { return await action(); }
  finally { [pg.Pool.prototype.connect, pg.Client.prototype.connect, Server.prototype.listen] = originals; }
}
module.exports = { responseContract, withoutConnections };
