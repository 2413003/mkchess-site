// The preview's stand-in for Firebase: everything stays in the page and is gone when it closes.
import { codes } from './codes.js';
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
  async reset() {}, async sendConfirm() {}, async confirm() {}, async undo() { return ''; }, async confirmed() { return true; }, async resetFor() { return ''; }, async newPassword() {}, async load() { return people.get(now).me; }, async save(me) { people.get(now).me = me; },
  async contact() { return people.get(now).contact || null; }, async saveContact(c) { people.get(now).contact = c; }, async dropContact() { delete people.get(now).contact; },
  async role() { return null; }, async howMany() { return 0; }, async accounts() { return []; }, async contacts() { return []; }, async plan() { return null; },
  async reminded() { return people.get(now).remind || {}; }, async remind(which, yes) { people.get(now).remind = { ...people.get(now).remind, [which]: yes }; }, async reminders() { return []; },
  async uniform() { return people.get(now).uniform || null; }, async knownAs() { return ''; }, async saveUniform(k) { people.get(now).uniform = k; }, async dropUniform() { delete people.get(now).uniform; },
  async toSend() { return 0; }, async uniforms() { return []; }, async sentUniform() {}, async dropUniformOf() {},
  async volunteer() { return null; }, async volunteers() { return []; }, async addVolunteer() {}, async helped() {}, async dropVolunteer() {},
  async returned() { return null; }, async removeNow() {},
  async signOut() { now = null; tell(null); },
  async remove(password) {
    if (people.get(now).password !== password) throw Object.assign(new Error(), { code: codes.wrong });
    people.delete(now); now = null; tell(null);
  },
};
