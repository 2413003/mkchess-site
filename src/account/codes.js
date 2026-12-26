// The things that can go wrong, by name: firebase.js throws them, account-src.js has the words for them.
export const codes = {
  wrong: 'mk/wrong', many: 'auth/too-many-requests', offline: 'auth/network-request-failed',
  email: 'auth/invalid-email', closed: 'mk/closed', expired: 'mk/expired', google: 'mk/google',
};
