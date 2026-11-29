"use client";
import { useEffect, useState } from "react";

export function UserChip() {
  const [name, setName] = useState("");
  useEffect(() => { setName(document.querySelector<HTMLElement>(".main")?.dataset.user || ""); }, []);
  const initials = name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "S";
  return <div className="chip-user" title={name}><i>{initials}</i><span>{name.split("@")[0]}</span></div>;
}
