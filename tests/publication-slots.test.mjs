import { test } from "node:test";
import assert from "node:assert/strict";
import { publicationSlots } from "../src/lib/publication-slots.ts";
const photo = (id, year="2026", contributor_id="alice") => ({id,contributor_id,photo_date:`${year}-01-01`});
function clientFor(rows, calls=[]) {
 return {from(table){
  assert.equal(table,"catalog_submissions");
  const call={}; calls.push(call);
  const query={select(c){assert.equal(c,"id");return query},eq(k,v){call[k]=v;return query},gte(k,v){call.from=v;return query},lte(k,v){call.to=v;return query},order(k){(call.order??=[]).push(k);return query},limit(n){assert.equal(n,11);return Promise.resolve(typeof rows==='function'?rows(call):rows)}};
  return query;
 }};
}
test("remaining photos have consecutive numbers independent of feed order and pagination",async()=>{
 const calls=[];
 const client=clientFor({data:[{id:"a"},{id:"c"}],error:null},calls);
 const numbers=await publicationSlots(client,[photo("c"),photo("a")]);
 assert.equal(numbers.get("a"),1);assert.equal(numbers.get("c"),2);
 assert.equal((await publicationSlots(client,[photo("c")])).get("c"),2);
 assert.deepEqual(calls[0].order,["photo_date","created_at","id"]);
});
test("numbering is scoped by contributor and year, with no query for an empty feed",async()=>{
 const calls=[];
 const client=clientFor(c=>({data:[{id:c.contributor_id+c.from.slice(0,4)}],error:null}),calls);
 assert.equal((await publicationSlots(client,[])).size,0);assert.equal(calls.length,0);
 const result=await publicationSlots(client,[photo("alice2026"),photo("alice2025","2025"),photo("bob2026","2026","bob")]);
 assert.deepEqual([...result.values()],[1,1,1]);assert.equal(calls.length,3);
});
test("failed, missing or over-limit results never invent a number",async()=>{
 for(const rows of [{data:null,error:{}},{data:[],error:null},{data:Array.from({length:11},(_,i)=>({id:String(i)})),error:null}])
  await assert.rejects(()=>publicationSlots(clientFor(rows),[photo("a")]));
});

test("backdated photos become number one and later photos shift across pages",async()=>{
 let rows=[{id:"later"},{id:"latest"}];
 const calls=[];
 const client=clientFor(()=>({data:rows,error:null}),calls);
 assert.equal((await publicationSlots(client,[photo("later")])).get("later"),1);
 rows=[{id:"backdated"},...rows];
 const numbers=await publicationSlots(client,[photo("latest"),photo("backdated"),photo("later")]);
 assert.equal(numbers.get("backdated"),1);assert.equal(numbers.get("later"),2);assert.equal(numbers.get("latest"),3);
 assert.deepEqual(calls[1].order,["photo_date","created_at","id"]);
});
