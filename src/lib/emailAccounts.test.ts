import { describe, expect, it } from "vitest";
import {
  MSA_TENANT_ID, accountColor, accountEmailOf, agoText, authorityFromClaims, callbackTarget, contactsAccount, contactsSwitchRule,
  disconnectRule, domainOf, idTokenClaims, initialsOf, orderAccounts, refreshAuthority, type AccountRow,
} from "./emailAccounts";
import { SCOPES, emailDirection, itemKey, mergeAccounts, messageToItem, refreshScopes, tagAccount, type CommItem } from "./comms";

const jwt = (claims: Record<string, unknown>) => `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;
const SELAH_TID = "11111111-2222-3333-4444-555555555555";

describe("authority (which Microsoft endpoint refreshes an account)", () => {
  it("reads the tenant from the id_token", () => {
    expect(authorityFromClaims(idTokenClaims(jwt({ tid: SELAH_TID, preferred_username: "a@b.com" })))).toBe(SELAH_TID);
  });
  it("personal Outlook.com accounts use consumers", () => {
    expect(authorityFromClaims(idTokenClaims(jwt({ tid: MSA_TENANT_ID })))).toBe("consumers");
    expect(authorityFromClaims({ tid: MSA_TENANT_ID.toUpperCase() })).toBe("consumers");
  });
  it("unknown or missing tenant falls back to organizations", () => {
    expect(authorityFromClaims({})).toBe("organizations");
    expect(authorityFromClaims(idTokenClaims("not-a-jwt"))).toBe("organizations");
    expect(authorityFromClaims({ tid: "common" })).toBe("organizations");
  });
  it("existing connections (no stored authority) keep refreshing against the portal's own tenant", () => {
    expect(refreshAuthority(null, SELAH_TID)).toBe(SELAH_TID);
    expect(refreshAuthority("", SELAH_TID)).toBe(SELAH_TID);
    expect(refreshAuthority(undefined, undefined)).toBe("organizations");
  });
  it("new connections refresh against their own stored authority", () => {
    expect(refreshAuthority("consumers", SELAH_TID)).toBe("consumers");
    expect(refreshAuthority("abc-tenant", SELAH_TID)).toBe("abc-tenant");
  });
  it("decodes UTF-8 id_token claims", () => {
    expect(idTokenClaims(jwt({ name: "Zoë Payne" })).name).toBe("Zoë Payne");
  });
});

describe("sign-in scopes", () => {
  it("asks for sign-in, contacts, mail and calendar", () => {
    for (const s of ["openid", "profile", "email", "offline_access", "User.Read", "Contacts.ReadWrite", "Mail.Read", "Calendars.Read"]) expect(SCOPES.split(" ")).toContain(s);
  });
  it("refresh keeps asking only for what was granted (never openid/profile/email)", () => {
    expect(refreshScopes("openid profile email https://graph.microsoft.com/Mail.Read https://graph.microsoft.com/User.Read")).toBe("offline_access Mail.Read User.Read");
  });
});

describe("account email", () => {
  it("prefers Graph mail, then sign-in name, then claims; lower-case", () => {
    expect(accountEmailOf({ mail: "Nathan@Selahimpact.com", userPrincipalName: "x@y.com" })).toBe("nathan@selahimpact.com");
    expect(accountEmailOf({ mail: null, userPrincipalName: "Me@Outlook.com" })).toBe("me@outlook.com");
    expect(accountEmailOf({}, { preferred_username: "p@live.com" })).toBe("p@live.com");
    expect(accountEmailOf({ userPrincipalName: "guest_x.com#EXT#@tenant.onmicrosoft.com" }, { email: "guest@x.com" })).toBe("guest@x.com");
    expect(accountEmailOf(null)).toBeNull();
  });
});

const rows = (...r: Partial<AccountRow>[]): AccountRow[] => r.map((x, i) => ({ id: `a${i + 1}`, account_email: null, contacts_sync: false, ...x }));

describe("connect / reconnect target", () => {
  it("the very first account becomes the contacts account", () => {
    expect(callbackTarget([], "nathan@selahimpact.com")).toEqual({ action: "insert", contactsSync: true });
  });
  it("adding a second account does not take over contacts", () => {
    expect(callbackTarget(rows({ account_email: "nathan@selahimpact.com", contacts_sync: true }), "nathan@payne.net")).toEqual({ action: "insert", contactsSync: false });
  });
  it("same email updates that account instead of duplicating (case-insensitive)", () => {
    const r = rows({ account_email: "nathan@selahimpact.com", contacts_sync: true }, { account_email: "nathan@payne.net" });
    expect(callbackTarget(r, "NATHAN@payne.net")).toEqual({ action: "update", id: "a2", contactsSync: false });
    expect(callbackTarget(r, "nathan@selahimpact.com", "a2")).toEqual({ action: "update", id: "a1", contactsSync: true });
  });
  it("reconnect that signs into a different email adds a new account (never overwrites)", () => {
    const r = rows({ account_email: "nathan@selahimpact.com", contacts_sync: true });
    expect(callbackTarget(r, "someone@else.com", "a1")).toEqual({ action: "insert", contactsSync: false });
  });
  it("reconnect of an account with no email on file updates it", () => {
    expect(callbackTarget(rows({ contacts_sync: true }), "n@x.com", "a1")).toEqual({ action: "update", id: "a1", contactsSync: true });
  });
});

describe("contacts account rules", () => {
  const r = rows({ account_email: "b@b.com", created_at: "2026-02" }, { account_email: "a@a.com", contacts_sync: true, created_at: "2026-03" }, { account_email: "c@c.com", created_at: "2026-01" });
  it("finds and lists the contacts account first, then oldest", () => {
    expect(contactsAccount(r)?.id).toBe("a2");
    expect(orderAccounts(r).map((x) => x.id)).toEqual(["a2", "a3", "a1"]);
  });
  it("the contacts account can't be disconnected while others exist", () => {
    expect(disconnectRule(r, "a2").ok).toBe(false);
    expect(disconnectRule(r, "a1").ok).toBe(true);
    expect(disconnectRule(r, "zzz").ok).toBe(false);
  });
  it("the only account can be disconnected", () => {
    expect(disconnectRule(rows({ account_email: "a@a.com", contacts_sync: true }), "a1")).toEqual({ ok: true });
  });
  it("switching names the previous contacts account", () => {
    expect(contactsSwitchRule(r, "a1")).toEqual({ ok: true, previous: "a2" });
    expect(contactsSwitchRule(r, "a2")).toEqual({ ok: true, previous: null });
    expect(contactsSwitchRule(r, "nope").ok).toBe(false);
  });
});

describe("display helpers", () => {
  it("domain, initials, color, ago", () => {
    expect(domainOf("Nathan@PaynePlumbingCo.net")).toBe("payneplumbingco.net");
    expect(initialsOf("Selah Consulting", "x@y.com")).toBe("SC");
    expect(initialsOf(null, "nathan@x.com")).toBe("NA");
    expect(accountColor(0)).toBe("var(--sl-yellow-ink)");
    expect(accountColor(1, "--sl-lime")).toBe("var(--sl-lime)");
    expect(accountColor(2, "red; background:url(x)")).toBe(accountColor(2));
    const now = Date.parse("2026-12-01T12:00:00Z");
    expect(agoText("2026-12-01T11:55:00Z", now)).toBe("5 Min Ago");
    expect(agoText("2026-12-01T09:00:00Z", now)).toBe("3 Hr Ago");
    expect(agoText(null, now)).toBe("Not Yet");
  });
});

describe("Recent Communications across accounts", () => {
  const msg = (id: string, imid: string | null, from: string, at: string) => ({
    id, internetMessageId: imid, subject: `S ${id}`, from: { emailAddress: { address: from } }, toRecipients: [], receivedDateTime: at, sentDateTime: at,
  });
  it("mail from any of your accounts counts as Sent", () => {
    expect(emailDirection("nathan@payne.net", ["nathan@selahimpact.com", "nathan@payne.net"])).toBe("sent");
    expect(emailDirection("client@x.com", ["nathan@selahimpact.com"])).toBe("received");
    expect(emailDirection("a@b.com", null)).toBe("received");
  });
  it("de-duplicates the same email seen in two mailboxes and lists both accounts", () => {
    const boxes = ["nathan@selahimpact.com", "nathan@payne.net"];
    const a = tagAccount([messageToItem(msg("sel-1", "<abc@x>", "client@x.com", "2026-11-20T10:00:00Z"), boxes), messageToItem(msg("sel-2", "<only@x>", "client@x.com", "2026-11-22T10:00:00Z"), boxes)], "A", boxes[0]);
    const b = tagAccount([messageToItem(msg("pay-9", "<ABC@x>", "client@x.com", "2026-11-20T10:00:00Z"), boxes), messageToItem(msg("pay-8", null, "client@x.com", "2026-11-25T10:00:00Z"), boxes)], "B", boxes[1]);
    const out = mergeAccounts([a, b]);
    expect(out.map((i) => i.id)).toEqual(["pay-8", "sel-2", "sel-1"]);
    const dup = out.find((i) => i.id === "sel-1")!;
    expect(dup.accountId).toBe("A");
    expect(dup.seenIn?.map((s) => [s.accountId, s.itemId])).toEqual([["A", "sel-1"], ["B", "pay-9"]]);
    expect(a[0].seenIn).toHaveLength(1); // inputs are not changed
  });
  it("keeps emails and meetings with the same id apart, and sorts upcoming soonest first", () => {
    const e = { kind: "email", globalId: "x", at: "2026-12-05T00:00:00Z" } as CommItem, m = { kind: "meeting", globalId: "x", at: "2026-12-03T00:00:00Z" } as CommItem;
    const out = mergeAccounts([tagAccount([{ ...e, id: "1" }, { ...m, id: "2" }], "A", null)], true);
    expect(out.map((i) => i.kind)).toEqual(["meeting", "email"]);
  });
  it("item keys differ per account", () => {
    expect(itemKey({ id: "1", accountId: "A" })).not.toBe(itemKey({ id: "1", accountId: "B" }));
  });
});
