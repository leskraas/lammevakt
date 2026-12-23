// Every POST to the app's server waits 300 ms before it is handled.
import http from 'node:http'
const emit = http.Server.prototype.emit
http.Server.prototype.emit = function (name, req, ...rest) {
  if (name === 'request' && req.method === 'POST') { setTimeout(() => emit.call(this, name, req, ...rest), 300); return true }
  return emit.call(this, name, req, ...rest)
}
