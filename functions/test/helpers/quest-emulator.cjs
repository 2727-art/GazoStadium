"use strict";
const assert=require("node:assert/strict");

// Run against the loopback demo only, with its existing AnjuPay ledger initialized.
const project = "demo-gazostadium";
const authBase = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:";
const firestoreBase = "http://127.0.0.1:8080/v1/projects/" + project + "/databases/(default)/documents/";
const functionsBase = "http://127.0.0.1:5001/" + project + "/us-central1/";
const adminHeaders = {Authorization: "Bearer owner"};
const rootDb = "http://127.0.0.1:9000/online/economy/";

function emulatorToken() {
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return [encode({alg: "none", typ: "JWT"}), encode({
    aud: ["projects/" + project], iss: "https://firebaseappcheck.googleapis.com/" + project,
    sub: "1:000000000000:web:0000000000000000000000", iat: now, exp: now + 3600,
  }), "emulator"].join(".");
}

async function createGuest(t,opening) {
  const signup = await fetch(authBase + "signUp?key=demo-api-key", {
    method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({returnSecureToken: true}),
  });
  assert.ok(signup.ok);
  const {localId: uid, idToken} = await signup.json();
  const wallet = firestoreBase + "wallets/" + uid;
  const inventory = firestoreBase + "questInventories/" + uid;
  const legacy = rootDb + uid + ".json?ns=" + project + "-default-rtdb";
  const authHeaders = {Authorization: "Bearer " + idToken, "Content-Type": "application/json", "X-Firebase-AppCheck": emulatorToken()};
  async function act(data, auth = true, callable = "questShopAction") {
    const response = await fetch(functionsBase + callable, {
      method: "POST", headers: auth ? authHeaders : {...authHeaders, Authorization: ""}, body: JSON.stringify({data}),
    });
    const body = await response.json();
    if (!response.ok) throw Object.assign(new Error(body.error?.message), {code: body.error?.status,details:body.error?.details});
    return body.result;
  }
  async function children(base, collection) {
    const url=new URL(base+"/"+collection);
    url.searchParams.set("pageSize","100");
    const docs=[];
    while (true) {
      const response=await fetch(url,{headers:adminHeaders});
      assert.ok(response.ok);
      const page=await response.json();
      docs.push(...(page.documents || []));
      if (!page.nextPageToken) return docs;
      url.searchParams.set("pageToken",page.nextPageToken);
    }
  }
  t.after(async () => {
    const subdocs = [...await children(wallet, "anjuPayEntries"), ...await children(inventory, "operations")];
    await Promise.all(subdocs.map(doc => fetch("http://127.0.0.1:8080/v1/" + doc.name, {method: "DELETE", headers: adminHeaders})));
    await Promise.all([wallet, inventory, legacy,firestoreBase+"questFishRecords/"+uid,firestoreBase+"questDungeonRecords/"+uid]
      .map(url => fetch(url, {method: "DELETE", headers: adminHeaders})));
    await fetch(authBase + "delete?key=demo-api-key", {
      method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({idToken}),
    });
  });
  assert.ok((await fetch(legacy, {method: "PUT", headers: adminHeaders, body: JSON.stringify({points: opening})})).ok);
  return {act,uid,inventory,wallet,legacy,authHeaders};
}

module.exports={createGuest,project,firestoreBase,adminHeaders};
