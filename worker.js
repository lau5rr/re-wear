const CORS={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET,POST,DELETE,OPTIONS","Access-Control-Allow-Headers":"Content-Type,X-Telegram-Init-Data"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8",...CORS}});
const fail=(error,status=400)=>json({error},status);
async function auth(initData,token){
 if(!initData||!token)return null;
 const p=new URLSearchParams(initData),hash=p.get("hash"),authDate=Number(p.get("auth_date"));
 if(!hash||!authDate||Math.abs(Date.now()/1000-authDate)>3600)return null;
 p.delete("hash");p.delete("signature");
 const check=[...p.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+"="+v).join("\n");
 const enc=new TextEncoder();
 const k1=await crypto.subtle.importKey("raw",enc.encode("WebAppData"),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const secret=await crypto.subtle.sign("HMAC",k1,enc.encode(token));
 const k2=await crypto.subtle.importKey("raw",secret,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const sig=await crypto.subtle.sign("HMAC",k2,enc.encode(check));
 const actual=[...new Uint8Array(sig)].map(x=>x.toString(16).padStart(2,"0")).join("");
 if(actual.length!==hash.length||![...actual].every((c,i)=>c===hash[i]))return null;
 try{return JSON.parse(p.get("user")||"null")}catch{return null}
}
const run=(db,sql,...args)=>db.prepare(sql).bind(...args).run();
export default {async fetch(req,env){
 if(req.method==="OPTIONS")return new Response(null,{headers:CORS});
 const u=new URL(req.url),path=u.pathname;
 if(path==="/health")return json({ok:true,service:"RE:WEAR API",database:!!env.DB});
 if(!path.startsWith("/api/"))return fail("Not found",404);
 if(!env.DB||!env.BOT_TOKEN)return fail("Server is not configured",503);
 const user=await auth(req.headers.get("X-Telegram-Init-Data"),env.BOT_TOKEN);
 if(!user?.id)return fail("Открой RE:WEAR через Telegram",401);
 const id=String(user.id);
 await run(env.DB,"INSERT INTO players(telegram_id,username,first_name) VALUES(?,?,?) ON CONFLICT(telegram_id) DO UPDATE SET username=excluded.username,first_name=excluded.first_name",id,user.username||null,user.first_name||"Player");
 if(path==="/api/me"&&req.method==="GET"){
  const player=await env.DB.prepare("SELECT telegram_id,username,first_name,cash,created_at FROM players WHERE telegram_id=?").bind(id).first();
  const inv=await env.DB.prepare("SELECT w.id AS instance_id,w.item_id,w.condition,w.acquired_at,c.brand,c.name,c.category,c.price,c.shape,c.color FROM wardrobe_items w JOIN catalog c ON c.item_id=w.item_id WHERE w.owner_id=? AND w.status='owned' ORDER BY w.acquired_at DESC").bind(id).all();
  const profile=await env.DB.prepare("SELECT skin,hair,hair_style,face_style,equipped FROM player_profiles WHERE telegram_id=?").bind(id).first();
  const jobs=await env.DB.prepare("SELECT job_id,shifts,xp FROM player_jobs WHERE telegram_id=?").bind(id).all();
  return json({player,inventory:inv.results,profile:profile||{skin:"#b97852",hair:"#24201e",hair_style:"Short",face_style:"Calm",equipped:"{}"},jobs:jobs.results});
 }
 if(path==="/api/catalog"&&req.method==="GET"){
  const rows=await env.DB.prepare("SELECT item_id,brand,name,category,price,condition,shape,color,source FROM catalog ORDER BY source,brand,name").all();return json({items:rows.results});
 }
 if(path==="/api/market"&&req.method==="GET"){
  const rows=await env.DB.prepare("SELECT l.id,l.item_instance_id,l.asking_price,l.condition,c.brand,c.name,c.category,c.shape,c.color,p.username,p.first_name FROM listings_v2 l JOIN wardrobe_items w ON w.id=l.item_instance_id JOIN catalog c ON c.item_id=w.item_id JOIN players p ON p.telegram_id=l.seller_id WHERE l.status='active' AND l.seller_id<>? ORDER BY l.created_at DESC LIMIT 80").bind(id).all();return json({listings:rows.results});
 }
 if(path==="/api/store/buy"&&req.method==="POST"){
  const b=await req.json().catch(()=>({})),itemId=Number(b.itemId);
  if(!Number.isInteger(itemId))return fail("Некорректная вещь");
  const item=await env.DB.prepare("SELECT item_id,price FROM catalog WHERE item_id=?").bind(itemId).first();if(!item)return fail("Вещь не найдена",404);
  const out=await env.DB.batch([
   env.DB.prepare("UPDATE players SET cash=cash-? WHERE telegram_id=? AND cash>=?").bind(item.price,id,item.price),
   env.DB.prepare("INSERT INTO wardrobe_items(owner_id,item_id,condition,status) SELECT ?,?,100,'owned' WHERE changes()=1").bind(id,itemId)
  ]);
  if(!out[0]?.meta?.changes)return fail("Недостаточно средств",409);
  const p=await env.DB.prepare("SELECT cash FROM players WHERE telegram_id=?").bind(id).first();return json({ok:true,cash:p.cash});
 }
 if(path==="/api/market/list"&&req.method==="POST"){
  const b=await req.json().catch(()=>({})),instance=Number(b.instanceId),price=Math.floor(Number(b.price));
  if(!Number.isInteger(instance)||!Number.isInteger(price)||price<1||price>10000000)return fail("Проверь вещь и цену");
  const out=await env.DB.batch([
   env.DB.prepare("UPDATE wardrobe_items SET status='listed' WHERE id=? AND owner_id=? AND status='owned'").bind(instance,id),
   env.DB.prepare("INSERT INTO listings_v2(seller_id,item_instance_id,asking_price,condition,status) SELECT ?,id,?,condition,'active' FROM wardrobe_items WHERE id=? AND owner_id=? AND status='listed' AND changes()=1").bind(id,price,instance,id)
  ]);
  if(!out[0]?.meta?.changes)return fail("Эта вещь уже выставлена или не принадлежит тебе",409);
  return json({ok:true,listingId:out[1]?.meta?.last_row_id},201);
 }
 if(path==="/api/market/mine"&&req.method==="GET"){
  const rows=await env.DB.prepare("SELECT l.id,l.asking_price,l.condition,c.brand,c.name,c.shape,c.color FROM listings_v2 l JOIN wardrobe_items w ON w.id=l.item_instance_id JOIN catalog c ON c.item_id=w.item_id WHERE l.seller_id=? AND l.status='active' ORDER BY l.created_at DESC").bind(id).all();return json({listings:rows.results});
 }
 if(path.startsWith("/api/market/")&&path.endsWith("/buy")&&req.method==="POST"){
  const listingId=Number(path.split("/")[3]);if(!Number.isInteger(listingId))return fail("Некорректное объявление");
  const listing=await env.DB.prepare("SELECT id,seller_id,item_instance_id,asking_price FROM listings_v2 WHERE id=? AND status='active'").bind(listingId).first();
  if(!listing||listing.seller_id===id)return fail("Объявление недоступно",404);
  const out=await env.DB.batch([
   env.DB.prepare("UPDATE players SET cash=cash-? WHERE telegram_id=? AND cash>=?").bind(listing.asking_price,id,listing.asking_price),
   env.DB.prepare("UPDATE listings_v2 SET status='sold' WHERE id=? AND status='active' AND changes()=1").bind(listingId),
   env.DB.prepare("UPDATE wardrobe_items SET owner_id=?,status='owned' WHERE id=? AND status='listed' AND changes()=1").bind(id,listing.item_instance_id),
   env.DB.prepare("UPDATE players SET cash=cash+? WHERE telegram_id=? AND EXISTS(SELECT 1 FROM listings_v2 WHERE id=? AND status='sold' AND item_instance_id=?)").bind(listing.asking_price,listing.seller_id,listingId,listing.item_instance_id)
  ]);
  if(!out[0]?.meta?.changes||!out[1]?.meta?.changes||!out[2]?.meta?.changes)return fail("Не удалось завершить сделку",409);
  const p=await env.DB.prepare("SELECT cash FROM players WHERE telegram_id=?").bind(id).first();return json({ok:true,cash:p.cash});
 }
 if(path.startsWith("/api/market/")&&req.method==="DELETE"){
  const listingId=Number(path.split("/").pop());
  const out=await env.DB.batch([
   env.DB.prepare("UPDATE listings_v2 SET status='cancelled' WHERE id=? AND seller_id=? AND status='active'").bind(listingId,id),
   env.DB.prepare("UPDATE wardrobe_items SET status='owned' WHERE id=(SELECT item_instance_id FROM listings_v2 WHERE id=? AND seller_id=?) AND owner_id=? AND status='listed' AND changes()=1").bind(listingId,id,id)
  ]);
  if(!out[0]?.meta?.changes)return fail("Объявление не найдено",404);return json({ok:true});
 }
 if(path==="/api/repair"&&req.method==="POST"){
  const b=await req.json().catch(()=>({})),instance=Number(b.instanceId);
  const item=await env.DB.prepare("SELECT id,condition FROM wardrobe_items WHERE id=? AND owner_id=? AND status='owned'").bind(instance,id).first();if(!item)return fail("Вещь не найдена",404);
  const cost=Math.max(0,Math.ceil((100-item.condition)*9));if(!cost)return fail("Вещь уже в отличном состоянии");
  const out=await env.DB.batch([
   env.DB.prepare("UPDATE players SET cash=cash-? WHERE telegram_id=? AND cash>=?").bind(cost,id,cost),
   env.DB.prepare("UPDATE wardrobe_items SET condition=100 WHERE id=? AND owner_id=? AND status='owned' AND changes()=1").bind(instance,id)
  ]);
  if(!out[0]?.meta?.changes||!out[1]?.meta?.changes)return fail("Недостаточно средств или вещь уже изменилась",409);
  const p=await env.DB.prepare("SELECT cash FROM players WHERE telegram_id=?").bind(id).first();return json({ok:true,cash:p.cash});
 }
 if(path==="/api/profile"&&req.method==="POST"){
  const b=await req.json().catch(()=>({})),allowed={skin:/^#[0-9a-f]{6}$/i,hair:/^#[0-9a-f]{6}$/i,hairStyle:/^(Short|Medium|Long)$/i,faceStyle:/^(Calm|Smile|Serious)$/i};
  const skin=String(b.skin||"#b97852"),hair=String(b.hair||"#24201e"),hs=String(b.hairStyle||"Short"),fs=String(b.faceStyle||"Calm");
  if(!allowed.skin.test(skin)||!allowed.hair.test(hair)||!allowed.hairStyle.test(hs)||!allowed.faceStyle.test(fs))return fail("Некорректные настройки персонажа");
  await run(env.DB,"INSERT INTO player_profiles(telegram_id,skin,hair,hair_style,face_style) VALUES(?,?,?,?,?) ON CONFLICT(telegram_id) DO UPDATE SET skin=excluded.skin,hair=excluded.hair,hair_style=excluded.hair_style,face_style=excluded.face_style",id,skin,hair,hs,fs);return json({ok:true});
 }
 if(path==="/api/equip"&&req.method==="POST"){
  const b=await req.json().catch(()=>({})),instance=Number(b.instanceId),slot=String(b.slot||"");
  if(!["Верх","Низ","Обувь","Аксессуар"].includes(slot))return fail("Некорректный слот");
  const owned=await env.DB.prepare("SELECT w.id,c.category FROM wardrobe_items w JOIN catalog c ON c.item_id=w.item_id WHERE w.id=? AND w.owner_id=? AND w.status='owned'").bind(instance,id).first();
  if(!owned||owned.category!==slot)return fail("Вещь не подходит для этого слота",403);
  const profile=await env.DB.prepare("SELECT equipped FROM player_profiles WHERE telegram_id=?").bind(id).first(),eq=JSON.parse(profile?.equipped||"{}");eq[slot]=instance;
  await run(env.DB,"INSERT INTO player_profiles(telegram_id,equipped) VALUES(?,?) ON CONFLICT(telegram_id) DO UPDATE SET equipped=excluded.equipped",id,JSON.stringify(eq));return json({ok:true,equipped:eq});
 }
 if(path==="/api/secondhand/sell"&&req.method==="POST"){
  const b=await req.json().catch(()=>({})),instance=Number(b.instanceId);
  const item=await env.DB.prepare("SELECT w.id,w.condition,c.price FROM wardrobe_items w JOIN catalog c ON c.item_id=w.item_id WHERE w.id=? AND w.owner_id=? AND w.status='owned'").bind(instance,id).first();
  if(!item)return fail("Вещь не найдена",404);
  const payout=Math.max(25,Math.floor(item.price*0.28*item.condition/100));
  const out=await env.DB.batch([
   env.DB.prepare("DELETE FROM wardrobe_items WHERE id=? AND owner_id=? AND status='owned'").bind(instance,id),
   env.DB.prepare("UPDATE players SET cash=cash+? WHERE telegram_id=? AND changes()=1").bind(payout,id)
  ]);
  if(!out[0]?.meta?.changes)return fail("Не удалось продать вещь",409);return json({ok:true,cash:(await env.DB.prepare("SELECT cash FROM players WHERE telegram_id=?").bind(id).first()).cash,payout});
 }
 if(path.startsWith("/api/player/")&&path.endsWith("/wardrobe")&&req.method==="GET"){
  const targetId=decodeURIComponent(path.split("/")[3]||"");
  if(!targetId||targetId.length>64)return fail("Некорректный ID игрока");
  const player=await env.DB.prepare("SELECT telegram_id,username,first_name FROM players WHERE telegram_id=?").bind(targetId).first();
  if(!player)return fail("Игрок не найден",404);
  const rows=await env.DB.prepare("SELECT w.id AS instance_id,w.condition,c.brand,c.name,c.category,c.shape,c.color FROM wardrobe_items w JOIN catalog c ON c.item_id=w.item_id WHERE w.owner_id=? AND w.status='owned' ORDER BY w.acquired_at DESC LIMIT 60").bind(targetId).all();
  return json({player,items:rows.results});
 }
 if(path==="/api/trades"&&req.method==="GET"){
  const rows=await env.DB.prepare("SELECT t.id,t.from_id,t.to_id,t.offered_instance_id,t.requested_instance_id,t.status,t.created_at,fo.first_name AS from_name,fc.brand AS offered_brand,fc.name AS offered_name,tc.brand AS requested_brand,tc.name AS requested_name FROM trade_offers t JOIN players fo ON fo.telegram_id=t.from_id JOIN wardrobe_items fw ON fw.id=t.offered_instance_id JOIN catalog fc ON fc.item_id=fw.item_id JOIN wardrobe_items tw ON tw.id=t.requested_instance_id JOIN catalog tc ON tc.item_id=tw.item_id WHERE (t.to_id=? OR t.from_id=?) AND t.status='pending' ORDER BY t.created_at DESC LIMIT 40").bind(id,id).all();return json({trades:rows.results});
 }
 if(path==="/api/trades"&&req.method==="POST"){
  const b=await req.json().catch(()=>({})),toId=String(b.toId||""),offered=Number(b.offeredInstanceId),requested=Number(b.requestedInstanceId);
  if(!toId||toId===id||!Number.isInteger(offered)||!Number.isInteger(requested))return fail("Проверь данные обмена");
  const target=await env.DB.prepare("SELECT telegram_id FROM players WHERE telegram_id=?").bind(toId).first();if(!target)return fail("Игрок не найден",404);
  const a=await env.DB.prepare("SELECT id FROM wardrobe_items WHERE id=? AND owner_id=? AND status='owned'").bind(offered,id).first();
  const b2=await env.DB.prepare("SELECT id FROM wardrobe_items WHERE id=? AND owner_id=? AND status='owned'").bind(requested,toId).first();
  if(!a||!b2)return fail("Одна из вещей уже недоступна",409);
  const r=await run(env.DB,"INSERT INTO trade_offers(from_id,to_id,offered_instance_id,requested_instance_id) VALUES(?,?,?,?)",id,toId,offered,requested);return json({ok:true,tradeId:r.meta.last_row_id},201);
 }
 if(path.startsWith("/api/trades/")&&path.endsWith("/accept")&&req.method==="POST"){
  const tradeId=Number(path.split("/")[3]),t=await env.DB.prepare("SELECT * FROM trade_offers WHERE id=? AND to_id=? AND status='pending'").bind(tradeId,id).first();if(!t)return fail("Предложение уже недоступно",404);
  const out=await env.DB.batch([
   env.DB.prepare("UPDATE trade_offers SET status='accepted' WHERE id=? AND to_id=? AND status='pending' AND EXISTS(SELECT 1 FROM wardrobe_items WHERE id=? AND owner_id=? AND status='owned') AND EXISTS(SELECT 1 FROM wardrobe_items WHERE id=? AND owner_id=? AND status='owned')").bind(tradeId,id,t.offered_instance_id,t.from_id,t.requested_instance_id,id),
   env.DB.prepare("UPDATE wardrobe_items SET owner_id=? WHERE id=? AND owner_id=? AND status='owned' AND changes()=1").bind(id,t.offered_instance_id,t.from_id),
   env.DB.prepare("UPDATE wardrobe_items SET owner_id=? WHERE id=? AND owner_id=? AND status='owned' AND changes()=1").bind(t.from_id,t.requested_instance_id,id)
  ]);
  if(!out[0]?.meta?.changes||!out[1]?.meta?.changes||!out[2]?.meta?.changes)return fail("Обмен не состоялся: одна из вещей уже недоступна",409);return json({ok:true});
 }
 if(path.startsWith("/api/trades/")&&path.endsWith("/decline")&&req.method==="POST"){
  const tradeId=Number(path.split("/")[3]),r=await run(env.DB,"UPDATE trade_offers SET status='declined' WHERE id=? AND to_id=? AND status='pending'",tradeId,id);if(!r.meta.changes)return fail("Предложение не найдено",404);return json({ok:true});
 }
 if(path==="/api/jobs/shift"&&req.method==="POST"){
  const b=await req.json().catch(()=>({})),job=Number(b.jobId),pays=[450,620,550];if(!Number.isInteger(job)||!pays[job])return fail("Работа не найдена");
  const pay=pays[job];
  const out=await env.DB.batch([
   env.DB.prepare("UPDATE players SET cash=cash+? WHERE telegram_id=?").bind(pay,id),
   env.DB.prepare("INSERT INTO player_jobs(telegram_id,job_id,shifts,xp) VALUES(?,?,1,10) ON CONFLICT(telegram_id,job_id) DO UPDATE SET shifts=shifts+1,xp=xp+10").bind(id,job)
  ]);
  const p=await env.DB.prepare("SELECT cash FROM players WHERE telegram_id=?").bind(id).first();return json({ok:true,cash:p.cash,pay});
 }
 return fail("Not found",404);
}};
