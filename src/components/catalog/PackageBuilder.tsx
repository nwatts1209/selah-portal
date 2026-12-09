"use client";
/** Package builder: the items inside, separate vs bundle price, and what the client saves. */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NumberField } from "@/components/ui/NumberField";
import { Picker } from "@/components/ui/Picker";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { savePackage } from "@/lib/catalogActions";
import { expandPackage, isPickable, priceShort } from "@/lib/services";
import type { CatalogService, PackageItem } from "@/lib/types";
import "./catalog.css";

const m2 = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function PackageBuilder({ pkg, services, migrated }: { pkg: CatalogService; services: CatalogService[]; migrated: boolean }) {
  const startItems = (pkg.package_items ?? []).map((i) => ({ item_id: i.item_id, qty: i.qty }));
  const [items, setItems] = useState(startItems);
  const [price, setPrice] = useState<number | null>(pkg.package_price ?? null);
  const [busy, setBusy] = useState(false);
  const router = useRouter(); const toast = useToast();
  const asRows: PackageItem[] = items.map((i, sort) => ({ package_id: pkg.id, item_id: i.item_id, qty: i.qty, sort }));
  const x = expandPackage({ ...pkg, package_price: price }, services, asRows);
  const dirty = JSON.stringify(items) !== JSON.stringify(startItems) || price !== (pkg.package_price ?? null);
  const options = services.filter((s) => s.id !== pkg.id && s.kind !== "Package" && isPickable(s) && !items.some((i) => i.item_id === s.id))
    .map((s) => ({ value: s.id, label: s.name, sub: [s.code, priceShort(s)].filter(Boolean).join(" · ") }));

  async function save() {
    setBusy(true);
    const r = await savePackage(pkg.id, price, items);
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast("Package Saved"); router.refresh();
  }

  return (
    <div className="ci-recipe">
      <div className="ci-col">
        <div className="ci-part"><div className="ci-pt"><h4>Inside</h4><span className="meta">{x.parts.length}</span></div>
          <div className="ci-comps">
            {x.parts.map((p, i) => (
              <div key={p.item.id} className="ci-comp">
                <span className="g"><span className="mono ci-code">{p.item.code}</span><Link href={`/services/${p.item.id}`} className="ell"><b>{p.item.pricing_recipe ? `${p.item.name}: Bills` : p.item.name}</b></Link></span>
                <NumberField id={`pk-q-${p.item.id}`} aria-label="Quantity" value={p.qty} onChange={(v) => setItems((a) => a.map((y, j) => (j === i ? { ...y, qty: Math.max(1, Number(v) || 1) } : y)))} size="count" min={1} step="1" />
                <span className="ci-amt">{m2(p.amount)}</span>
                <button className="btn icon sm ghost danger" aria-label={`Remove ${p.item.name}`} title="Remove" onClick={() => setItems((a) => a.filter((_, j) => j !== i))}><Icon name="trash" /></button>
              </div>
            ))}
            {!x.parts.length && <p className="note">Add Items Below</p>}
          </div>
          <div className="field-row" style={{ marginTop: 12 }}><label className="fl" htmlFor="pk-add">Add Item</label>
            <Picker id="pk-add" value={null} options={options} allowEmpty={false} placeholder="Search Catalog…" onChange={(v) => v && setItems((a) => [...a, { item_id: v, qty: 1 }])} /></div>
        </div>
      </div>
      <div className="ci-col">
        <div className="ci-part"><div className="ci-pt"><h4>Price</h4></div>
          <div className="ci-stats ci-stats3">
            <div><small>Separate</small><b>{m2(x.separate)}</b></div>
            <div><small>Bundle</small><b>{m2(x.price)}</b></div>
            <div><small>Client Saves</small><b className="ci-good">{m2(x.discount)}</b></div>
          </div>
          <div className="field-row" style={{ marginTop: 12 }}><label className="fl" htmlFor="pk-price">Bundle Price</label>
            <NumberField id="pk-price" value={price} onChange={(v) => setPrice(v === "" ? null : Math.max(0, Number(v) || 0))} prefix="$" size="money" min={0} /></div>
          {x.recipe && <p className="note">+ {x.recipe.share_pct}% Share If Saved</p>}
        </div>
        <div className="set-acts">
          <button className="btn" disabled={busy || !dirty} onClick={() => { setItems(startItems); setPrice(pkg.package_price ?? null); }}>Cancel</button>
          <button className="btn primary" disabled={busy || !dirty || !migrated} title={migrated ? undefined : "Needs The Catalog Update"} onClick={save}>{busy ? "Saving…" : "Save Package"}</button>
        </div>
      </div>
    </div>
  );
}
