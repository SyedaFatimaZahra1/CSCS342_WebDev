import React from "react";
export function displayValue(value) { if (typeof value === "string") return value; if (value === null) return "None"; if (value === undefined) return "—"; try { return JSON.stringify(value); } catch { return String(value); } }
export function changedSet(structure) { return new Set(Array.isArray(structure?.changed) ? structure.changed.map(Number) : []); }
export function removedGhosts(structure, previousStructure) {
  if (!structure || !previousStructure) return [];
  const current=Array.isArray(structure.items)?structure.items:[], previous=Array.isArray(previousStructure.items)?previousStructure.items:[];
  if(previous.length<=current.length) return [];
  const counts=new Map(); current.forEach(x=>{const k=displayValue(x);counts.set(k,(counts.get(k)||0)+1);});
  const ghosts=[]; previous.forEach((item,index)=>{const k=displayValue(item),n=counts.get(k)||0;if(n)counts.set(k,n-1);else ghosts.push({item,index});}); return ghosts;
}
