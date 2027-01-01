// Accounts on Firebase: sign-in by Authentication, the one record per person in Firestore.
import { initializeApp } from 'firebase/app';
import {
  initializeAuth, browserLocalPersistence, browserPopupRedirectResolver, connectAuthEmulator,
  GoogleAuthProvider, EmailAuthProvider, signInWithRedirect, reauthenticateWithRedirect, getRedirectResult, reauthenticateWithCredential, getAdditionalUserInfo,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, verifyPasswordResetCode, confirmPasswordReset,
  sendEmailVerification, checkActionCode, applyActionCode, onAuthStateChanged, signOut, deleteUser,
} from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, collection, query, where, getDoc, getDocs, getCount, setDoc, updateDoc, deleteDoc, deleteField, arrayUnion, arrayRemove, serverTimestamp } from 'firebase/firestore/lite';

import { codes } from './codes.js';
const app = initializeApp(window.MK_FIREBASE);
const db = getFirestore(app);
let auth;

// Once signed in, a device stays signed in, in every tab and after a restart, until the person signs out.
// The sign-in is kept in localStorage, which can always be read at once. Firebase would rather use IndexedDB, but a tab that
// is asleep in the background can hold that shut, and a new tab then finds nobody signed in (seen on iPhones).
// The header's script (index.html) brings over a sign-in kept the old way, before 26 December 2026: window.mkFound.
const LEFT = 'mk-left';   // they chose to sign out: nothing old is brought back
const kept = () => { try { return Object.keys(localStorage).some((k) => k.startsWith('firebase:authUser:')); } catch (e) { return false; } };
const left = (yes) => { try { if (yes) localStorage.setItem(LEFT, '1'); else localStorage.removeItem(LEFT); } catch (e) { /* private browsing */ } };
// An account with Google on it can only be opened with Google (firebase/firestore.rules says why). How they signed in is in their pass.
function passwordOnGoogle(u) {
  if (!u.providerData.some((p) => p.providerId === 'google.com')) return false;
  try { return JSON.parse(atob(u.toJSON().stsTokenManager.accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).firebase.sign_in_provider === 'password'; }
  catch (e) { return false; }
}
export async function start() {
  let late = false;
  const found = Promise.resolve(window.mkFound);
  await Promise.race([found, new Promise((ok) => setTimeout(() => { late = true; ok(); }, 3000))]);
  auth = initializeAuth(app, { persistence: browserLocalPersistence, popupRedirectResolver: browserPopupRedirectResolver });
  if (TESTING) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8080); }
  if (late) found.then(() => { if (kept() && !auth.currentUser) location.reload(); });
  return backend;
}

const google = new GoogleAuthProvider();
const mine = () => doc(db, 'people', auth.currentUser.uid);
const myContact = () => doc(db, 'contacts', auth.currentUser.uid);
const myReminders = () => doc(db, 'reminders', auth.currentUser.uid);
const myLine = () => doc(db, 'accounts', auth.currentUser.uid);
const myUniform = () => doc(db, 'uniform', auth.currentUser.uid);
const helper = (address) => doc(db, 'volunteers', address);
// Whoever is signed in, once their address is proved to be theirs; null until then. Their pass says so too: one from before
// they confirmed is swapped for a new one, or the database would go on refusing them for up to an hour.
async function proved() {
  const u = auth.currentUser;
  if (!u || !u.emailVerified) return null;
  if (!(await u.getIdTokenResult()).claims.email_verified) await u.getIdToken(true);
  return u;
}
const plain = (s) => { const { updated, ...d } = s.data(); if (d.sent) d.sent = d.sent.toDate(); return d; };
// What someone has said about who is coming. A parent used to type in one school: records from before 1 January 2027 have that, until they next change something.
const told = (s) => { const { school, ...d } = plain(s); return school && !d.schools ? { ...d, schools: [school] } : d; };
// The site's owner can see everyone with an account. A page can't ask Firebase for that list, so each person's own page puts them on it
// as they sign in, and puts it right if anything has changed: address, whether it is confirmed, and the name Google gave us.
let listed = Promise.resolve();
const list = () => { listed = (async () => {
  const confirmed = !!(await proved()), u = auth.currentUser, name = (u.displayName || '').trim().slice(0, 100);
  const now = { email: u.email, confirmed, ...(name ? { name } : {}) }, was = (await getDoc(myLine())).data() || {};
  if (['email', 'confirmed', 'name'].some((k) => was[k] !== now[k])) await setDoc(myLine(), { ...now, joined: new Date(u.metadata.creationTime), updated: serverTimestamp() });
})().catch(() => {}); };   // the next visit tries again
const fail = (code) => Object.assign(new Error(code), { code });
const NO_MATCH = ['auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/wrong-password', 'auth/user-not-found'];
const CLOSED = ['auth/user-cancelled', 'auth/redirect-cancelled-by-user'];
const OLD_LINK = ['auth/expired-action-code', 'auth/invalid-action-code', 'auth/user-not-found', 'auth/user-disabled'];
const old = (e) => { throw OLD_LINK.includes(e.code) ? fail(codes.expired) : e; };
const quiet = (e) => { throw CLOSED.includes(e.code) ? fail(codes.closed) : e; };

const backend = {
  onUser(fn) {
    let why;
    onAuthStateChanged(auth, (u) => {
      if (u && passwordOnGoogle(u)) { why = codes.google; left(true); signOut(auth); return; }   // comes back here, signed out
      if (u) { left(false); list(); }
      const reason = why; why = undefined;
      fn(u && { email: u.email, password: u.providerData.some((p) => p.providerId === 'password'), confirm: !u.emailVerified }, reason);
    });
  },
  // The page itself goes to Google and comes back. (A pop-up becomes a second tab on phones, and people get stuck in it.)
  google() { return signInWithRedirect(auth, google); },
  // What they came back with: { isNew } from signing in, { confirmed } from proving it is them, or null if they turned back.
  async returned() {
    const r = await getRedirectResult(auth).catch(quiet);
    return r && { isNew: !!getAdditionalUserInfo(r)?.isNewUser, confirmed: r.operationType === 'reauthenticate' };
  },
  // One form for both: signs in, or joins if there is no account for that address. Firebase doesn't say which of
  // the two was wrong (so that nobody can test who has an account), so joining is what tells them apart.
  async email(address, password) {
    try { await signInWithEmailAndPassword(auth, address, password); return false; }
    catch (e) { if (!NO_MATCH.includes(e.code)) throw e; }
    try { await createUserWithEmailAndPassword(auth, address, password); }
    catch (e) { throw e.code === 'auth/email-already-in-use' ? fail(codes.wrong) : e; }
    this.sendConfirm().catch(() => {});   // not waited for. If it fails, their page has a Resend button
    return true;
  },
  async reset(address) { try { await sendPasswordResetEmail(auth, address); } catch (e) { if (e.code !== 'auth/user-not-found') throw e; } },
  // The link in that email opens account/ with a code (window.MK_RESET): whose it is, then the new password.
  async resetFor(code) { return verifyPasswordResetCode(auth, code).catch(old); },
  async newPassword(code, address, password) { await confirmPasswordReset(auth, code, password).catch(old); await signInWithEmailAndPassword(auth, address, password); },
  // The "confirm your email" email. It goes to the address of whoever is signed in, only when they join or ask for it again.
  // Its link opens Firebase's own page, whose Continue button comes back here. (Once Firebase lets us change where the link
  // goes, it opens account/ with a code, window.MK_CONFIRM, for confirm() to use.)
  // Someone here for their uniform comes back to that.
  async sendConfirm() { await sendEmailVerification(auth.currentUser, { url: location.origin + '/account/' + (location.hash === '#uniform' ? '#uniform' : '') }); },
  async confirm(code) {
    const bad = await applyActionCode(auth, code).then(() => null, (e) => e);
    await auth.authStateReady();
    const yes = await this.confirmed();   // a link pressed twice is no error to someone already confirmed
    if (bad && !yes) old(bad);
  },
  // The link that puts back an email address someone changed. The page has no way to change it, but a thief who knew the password could
  // ask Firebase directly. This device is signed out, ready for them to choose a new password. Returns the address.
  async undo(code) { const { data } = await checkActionCode(auth, code).catch(old); await applyActionCode(auth, code).catch(old); await this.signOut(); return data.email; },
  // Have they pressed the link since this page opened?
  async confirmed() { const u = auth.currentUser; if (u && !u.emailVerified) { await u.reload(); if (u.emailVerified) list(); } return !!u && u.emailVerified; },
  async load() { const s = await getDoc(mine()); return s.exists() ? told(s) : null; },
  async save(me) { await setDoc(mine(), { ...me, updated: serverTimestamp() }); },
  signOut() { left(true); return signOut(auth); },
  // Firebase only deletes an account just after a sign-in, so that is asked for first and nothing is ever half deleted.
  async remove(password) {
    const u = auth.currentUser;
    if (u.providerData.some((p) => p.providerId === 'password')) {
      try { await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, password)); }
      catch (e) { throw NO_MATCH.includes(e.code) || e.code === 'auth/missing-password' ? fail(codes.wrong) : e; }
    } else return reauthenticateWithRedirect(u, google);   // carries on in returned(), then removeNow()
    await this.removeNow();
  },
  // The emergency contact a parent adds, and, for session staff, everyone's.
  async contact() { const s = await getDoc(myContact()); return s.exists() ? plain(s) : null; },
  async saveContact(c) { await setDoc(myContact(), { ...c, updated: serverTimestamp() }); },
  async dropContact() { await deleteDoc(myContact()); },
  // Do they want an email about upcoming sessions (on), and about cancelled ones (cancelled)? Each is true, false or not there: never
  // chosen. Nothing is sent from here: session staff read the lists and send the emails themselves.
  async reminded() { return (await getDoc(myReminders())).data() || {}; },
  async remind(which, yes) { const u = await proved(); await setDoc(myReminders(), { email: u.email, [which]: yes, updated: serverTimestamp() }, { merge: true }); },
  async reminders() { return (await getDocs(collection(db, 'reminders'))).docs.map(plain); },
  // 'owner' (one person: Galen), 'staff' or null.
  async role() { const u = await proved(), s = u && await getDoc(doc(db, 'staff', u.email)); return s && s.exists() ? (s.data().owner === true ? 'owner' : 'staff') : null; },
  // For the owner: how many accounts there are, and everyone's, newest first, with what they have said about who is coming.
  async howMany() { await listed; return (await getCount(collection(db, 'accounts'))).data().count; },
  async accounts() {
    const [all, people] = await Promise.all(['accounts', 'people'].map((c) => getDocs(collection(db, c)))), said = new Map(people.docs.map((s) => [s.id, told(s)]));
    return all.docs.map((s) => ({ ...said.get(s.id), ...plain(s), joined: s.data().joined.toDate() })).sort((a, b) => b.joined - a.joined);
  },
  async contacts() { return (await getDocs(collection(db, 'contacts'))).docs.map(plain); },
  // Volunteers: one record each, named with their email address, written by session staff. They can read their own.
  async volunteer() { const u = await proved(); if (!u) return null; const s = await getDoc(helper(u.email.toLowerCase())); return s.exists() ? plain(s) : null; },
  async volunteers() { return (await getDocs(collection(db, 'volunteers'))).docs.map((s) => ({ email: s.id, ...plain(s) })); },
  async addVolunteer(address, name) { if (!(await getDoc(helper(address))).exists()) await setDoc(helper(address), { name, sessions: [], updated: serverTimestamp() }); },   // never over someone's history
  async helped(address, session, yes) { await updateDoc(helper(address), { sessions: yes ? arrayUnion(session) : arrayRemove(session), updated: serverTimestamp() }); },
  async dropVolunteer(address) { await deleteDoc(helper(address)); },
  // The uniform someone has asked for (size, name and home address) or been sent (size and when); and the name we know them by, to start them off.
  async uniform() { const s = await getDoc(myUniform()); return s.exists() ? plain(s) : null; },
  async knownAs() { const v = auth.currentUser.displayName ? null : await this.volunteer(); return auth.currentUser.displayName || (v && v.name) || ''; },
  async saveUniform(k) { const u = await proved(); await setDoc(myUniform(), { ...k, email: u.email, updated: serverTimestamp() }, { merge: true }); },   // merge: when they were last sent one stays
  async dropUniform() { await deleteDoc(myUniform()); },
  // For the owner: how many are waiting, everyone's, and marking one as sent, which takes the home address away for good.
  // known: they are on the volunteer or the staff list.
  async toSend() { return (await getCount(query(collection(db, 'uniform'), where('postcode', '>', '')))).data().count; },
  async uniforms() {
    const [all, team, staff] = await Promise.all(['uniform', 'volunteers', 'staff'].map((c) => getDocs(collection(db, c)))), known = new Set([...team.docs, ...staff.docs].map((s) => s.id.toLowerCase()));
    return all.docs.map((s) => ({ id: s.id, known: known.has(s.data().email.toLowerCase()), asked: s.data().updated.toDate(), ...plain(s) })).sort((a, b) => a.asked - b.asked);
  },
  async sentUniform(id) { const now = serverTimestamp(), gone = deleteField(); await updateDoc(doc(db, 'uniform', id), { address: gone, town: gone, postcode: gone, sent: now, updated: now }); },
  async dropUniformOf(id) { await deleteDoc(doc(db, 'uniform', id)); },
  // 'Member', 'Pro' or null. Only for an email address that is known to be theirs: anyone can type someone else's.
  async plan() {
    const u = window.MK_MEMBERS && await proved();
    if (!u) return null;
    return (await (await fetch(window.MK_MEMBERS, { method: 'POST', body: await u.getIdToken() })).json()).plan;
  },
  async removeNow() { await listed; await deleteDoc(myContact()); await deleteDoc(myReminders()); await deleteDoc(myUniform()); await deleteDoc(mine()); await deleteDoc(myLine()); left(true); await deleteUser(auth.currentUser); },
};
