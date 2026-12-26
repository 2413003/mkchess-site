// Accounts on Firebase: sign-in by Authentication, the one record per person in Firestore.
import { initializeApp } from 'firebase/app';
import {
  initializeAuth, browserLocalPersistence, browserPopupRedirectResolver, connectAuthEmulator,
  GoogleAuthProvider, EmailAuthProvider, signInWithRedirect, reauthenticateWithRedirect, getRedirectResult, reauthenticateWithCredential, getAdditionalUserInfo,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, verifyPasswordResetCode, confirmPasswordReset,
  sendEmailVerification, applyActionCode, onAuthStateChanged, signOut, deleteUser,
} from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, arrayUnion, arrayRemove, serverTimestamp } from 'firebase/firestore/lite';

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
const helper = (address) => doc(db, 'volunteers', address);
// Whoever is signed in, once their address is proved to be theirs; null until then. Their pass says so too: one from before
// they confirmed is swapped for a new one, or the database would go on refusing them for up to an hour.
async function proved() {
  const u = auth.currentUser;
  if (!u || !u.emailVerified) return null;
  if (!(await u.getIdTokenResult()).claims.email_verified) await u.getIdToken(true);
  return u;
}
const plain = (s) => { const { updated, ...d } = s.data(); return d; };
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
      if (u) left(false);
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
  async sendConfirm() { await sendEmailVerification(auth.currentUser, { url: location.origin + '/account/' }); },
  async confirm(code) {
    const bad = await applyActionCode(auth, code).then(() => null, (e) => e);
    await auth.authStateReady();
    const yes = await this.confirmed();   // a link pressed twice is no error to someone already confirmed
    if (bad && !yes) old(bad);
  },
  // Have they pressed the link since this page opened?
  async confirmed() { const u = auth.currentUser; if (u && !u.emailVerified) await u.reload(); return !!u && u.emailVerified; },
  async load() { const d = (await getDoc(mine())).data(); return d ? { who: d.who, city: d.city, ...(d.school ? { school: d.school } : {}) } : null; },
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
  async staff() { const u = await proved(); return !!u && (await getDoc(doc(db, 'staff', u.email))).exists(); },
  async contacts() { return (await getDocs(collection(db, 'contacts'))).docs.map(plain); },
  // Volunteers: one record each, named with their email address, written by session staff. They can read their own.
  async volunteer() { const u = await proved(); if (!u) return null; const s = await getDoc(helper(u.email.toLowerCase())); return s.exists() ? plain(s) : null; },
  async volunteers() { return (await getDocs(collection(db, 'volunteers'))).docs.map((s) => ({ email: s.id, ...plain(s) })); },
  async addVolunteer(address, name) { await setDoc(helper(address), { name, sessions: [], updated: serverTimestamp() }); },
  async helped(address, session, yes) { await updateDoc(helper(address), { sessions: yes ? arrayUnion(session) : arrayRemove(session), updated: serverTimestamp() }); },
  async dropVolunteer(address) { await deleteDoc(helper(address)); },
  // 'Member', 'Pro' or null. Only for an email address that is known to be theirs: anyone can type someone else's.
  async plan() {
    const u = window.MK_MEMBERS && await proved();
    if (!u) return null;
    return (await (await fetch(window.MK_MEMBERS, { method: 'POST', body: await u.getIdToken() })).json()).plan;
  },
  async removeNow() { await deleteDoc(myContact()); await deleteDoc(myReminders()); await deleteDoc(mine()); left(true); await deleteUser(auth.currentUser); },
};
