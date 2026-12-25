// Accounts on Firebase: sign-in by Authentication, the one record per person in Firestore.
import { initializeApp } from 'firebase/app';
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserPopupRedirectResolver, connectAuthEmulator,
  GoogleAuthProvider, EmailAuthProvider, signInWithPopup, reauthenticateWithPopup, reauthenticateWithCredential, getAdditionalUserInfo,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, verifyPasswordResetCode, confirmPasswordReset, onAuthStateChanged, signOut, deleteUser,
} from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore/lite';

export const codes = {
  wrong: 'mk/wrong', many: 'auth/too-many-requests', offline: 'auth/network-request-failed', blocked: 'auth/popup-blocked',
  email: 'auth/invalid-email', closed: 'mk/closed', expired: 'mk/expired',
};
const app = initializeApp(window.MK_FIREBASE);
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence], popupRedirectResolver: browserPopupRedirectResolver });
const db = getFirestore(app);
if (TESTING) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8080); }

const google = new GoogleAuthProvider();
const mine = () => doc(db, 'people', auth.currentUser.uid);
const fail = (code) => Object.assign(new Error(code), { code });
const NO_MATCH = ['auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/wrong-password', 'auth/user-not-found'];
const CLOSED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];
const OLD_LINK = ['auth/expired-action-code', 'auth/invalid-action-code', 'auth/user-not-found', 'auth/user-disabled'];
const old = (e) => { throw OLD_LINK.includes(e.code) ? fail(codes.expired) : e; };
const quiet = (e) => { throw CLOSED.includes(e.code) ? fail(codes.closed) : e; };

export const backend = {
  onUser(fn) {
    onAuthStateChanged(auth, (u) => fn(u && { email: u.email, password: u.providerData.some((p) => p.providerId === 'password') }));
  },
  async google() { const r = await signInWithPopup(auth, google).catch(quiet); return !!getAdditionalUserInfo(r)?.isNewUser; },
  // One form for both: signs in, or joins if there is no account for that address. Firebase doesn't say which of
  // the two was wrong (so that nobody can test who has an account), so joining is what tells them apart.
  async email(address, password) {
    try { await signInWithEmailAndPassword(auth, address, password); return false; }
    catch (e) { if (!NO_MATCH.includes(e.code)) throw e; }
    try { await createUserWithEmailAndPassword(auth, address, password); return true; }
    catch (e) { throw e.code === 'auth/email-already-in-use' ? fail(codes.wrong) : e; }
  },
  async reset(address) { try { await sendPasswordResetEmail(auth, address); } catch (e) { if (e.code !== 'auth/user-not-found') throw e; } },
  // The link in that email opens account/ with a code (window.MK_RESET): whose it is, then the new password.
  async resetFor(code) { return verifyPasswordResetCode(auth, code).catch(old); },
  async newPassword(code, address, password) { await confirmPasswordReset(auth, code, password).catch(old); await signInWithEmailAndPassword(auth, address, password); },
  async load() { const d = (await getDoc(mine())).data(); return d ? { who: d.who, city: d.city, ...(d.school ? { school: d.school } : {}) } : null; },
  async save(me) { await setDoc(mine(), { ...me, updated: serverTimestamp() }); },
  signOut() { return signOut(auth); },
  // Firebase only deletes an account just after a sign-in, so that is asked for first and nothing is ever half deleted.
  async remove(password) {
    const u = auth.currentUser;
    if (u.providerData.some((p) => p.providerId === 'password')) {
      try { await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, password)); }
      catch (e) { throw NO_MATCH.includes(e.code) || e.code === 'auth/missing-password' ? fail(codes.wrong) : e; }
    } else await reauthenticateWithPopup(u, google).catch(quiet);
    await deleteDoc(mine());
    await deleteUser(u);
  },
};
