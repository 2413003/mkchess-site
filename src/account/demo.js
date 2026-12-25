// The preview's stand-in for Firebase: everything stays in the page and is gone when it closes.
export const codes = { wrong: 'mk/wrong', many: 'x1', offline: 'x2', email: 'x4', closed: 'mk/closed', expired: 'mk/expired' };
const people = new Map();
let now = null, tell = () => {};
const enter = (email, password) => { const isNew = !people.has(email); if (isNew) people.set(email, { password, me: null }); now = email; tell({ email, password: !!password }); return isNew; };
export const backend = {
  onUser(fn) { tell = fn; fn(null); },
  async google() { return enter('you@gmail.com', ''); },
  async email(address, password) {
    const p = people.get(address);
    if (p && p.password !== password) throw Object.assign(new Error(), { code: codes.wrong });
    return enter(address, password);
  },
  async reset() {}, async resetFor() { return ''; }, async newPassword() {}, async load() { return people.get(now).me; }, async save(me) { people.get(now).me = me; },
  async returned() { return null; }, async removeNow() {},
  async signOut() { now = null; tell(null); },
  async remove(password) {
    if (people.get(now).password !== password) throw Object.assign(new Error(), { code: codes.wrong });
    people.delete(now); now = null; tell(null);
  },
};
