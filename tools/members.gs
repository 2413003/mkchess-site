/*
  Is the person signed in to mkchess.co.uk a paying member?  A Google Apps Script web app in Galen's Google account
  (script.google.com, project "MK Chess members"), because the site itself is only files and must never hold a Stripe key.

  The account page sends the pass it got when the person signed in. This asks Google who that is, and only if the email
  address is known to be theirs, asks Stripe whether that address has a membership running. The answer is one word.
  Nothing is stored, and nobody can ask about anyone but themselves.

  To set it up (once)
    1. Project Settings, Script Properties: STRIPE_KEY = a restricted key from the MK Chess Stripe account that can only
       READ Customers, Subscriptions and Products. Nothing else, so the worst a leaked key could do is look.
    2. Deploy, New deployment, Web app. Execute as: me. Who has access: anyone. Copy its address to MK_MEMBERS in account/index.html.
  After a change here, paste it there and use Deploy, Manage deployments, Edit, New version: the address stays the same.
*/
var FIREBASE_KEY = 'AIzaSyDOgo00LWg1eTpWk-X3MLeaq2dZIxe3G3Y';   // public: it is in the site's own page

function doPost(e) {
  var plan = null;
  try { plan = planFor(emailOf(e.postData.contents)); } catch (err) { console.error(err.message); return answer({ error: true }); }
  return answer({ plan: plan });
}
function answer(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function emailOf(pass) {
  var r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FIREBASE_KEY,
    { method: 'post', contentType: 'application/json', payload: JSON.stringify({ idToken: String(pass).slice(0, 5000) }), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return null;
  var u = (JSON.parse(r.getContentText()).users || [])[0];
  return u && u.emailVerified && !u.disabled ? u.email : null;
}

// Stripe keeps an address as it was typed, and looks it up exactly, so every membership is read and compared here.
function planFor(email) {
  if (!email) return null;
  var key = PropertiesService.getScriptProperties().getProperty('STRIPE_KEY');
  if (!key) throw new Error('STRIPE_KEY is not set');
  var found = null, after = '', page;
  do {
    page = stripe('/v1/subscriptions?limit=100&expand[]=data.customer&expand[]=data.plan.product' + after, key);
    for (var i = 0; i < page.data.length; i++) {
      var s = page.data[i], to = s.customer && s.customer.email;
      if (!to || to.trim().toLowerCase() !== email.trim().toLowerCase()) continue;
      if (['active', 'trialing', 'past_due'].indexOf(s.status) < 0) continue;   // past_due: a payment failed and Stripe is still trying
      var name = (s.plan && s.plan.product && s.plan.product.name) || '';
      if (/\bpro\b/i.test(name)) return 'Pro';
      if (/membership/i.test(name)) found = 'Member';
    }
    after = page.data.length ? '&starting_after=' + page.data[page.data.length - 1].id : '';
  } while (page.has_more);
  return found;
}
function stripe(path, key) {
  var r = UrlFetchApp.fetch('https://api.stripe.com' + path.replace(/\[\]/g, '%5B%5D'), { headers: { Authorization: 'Bearer ' + key, 'Stripe-Version': '2024-06-20' }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Stripe answered ' + r.getResponseCode());
  return JSON.parse(r.getContentText());
}

// To run by hand in the script editor, never from the site. None of them prints a name, an address or the key.
// check: how many people would see Member and Pro. (One made-up address is asked about too: it should be the only "none".)
function check() { var key = PropertiesService.getScriptProperties().getProperty('STRIPE_KEY'), who = {}, n = {}; stripe('/v1/subscriptions?limit=100&expand[]=data.customer&expand[]=data.plan.product', key).data.forEach(function (s) { if (s.customer && s.customer.email) who[s.customer.email.trim().toLowerCase()] = 1; }); Object.keys(who).concat('nobody@example.com').forEach(function (e) { var p = planFor(e) || 'none'; n[p] = (n[p] || 0) + 1; }); console.log(JSON.stringify(n)); }
// shape: is the saved key the right kind?   saved: is anything saved at all?
function shape() { var k = PropertiesService.getScriptProperties().getProperty('STRIPE_KEY'); console.log(k ? JSON.stringify({ length: k.length, restricted: /^rk_live_/.test(k), full: /^sk_/.test(k), publishable: /^pk_/.test(k), test: /_test_/.test(k), spaces: /\s/.test(k), odd: /[^A-Za-z0-9_\s]/.test(k) }) : 'not set'); }
function saved() { var all = PropertiesService.getScriptProperties().getProperties(); console.log(JSON.stringify(Object.keys(all).map(function (n) { return { nameLength: n.length, nameIsKey: /^[rs]k_/.test(n), valueLength: all[n].length, valueIsKey: /^rk_live_/.test(all[n]) }; }))); }
