// firebase.js, loaded behind the page: each call waits until it has arrived.
const arrived = import(BACK).then((m) => m.backend);
export const backend = new Proxy({}, { get: (_, name) => async (...args) => (await arrived)[name](...args) });
