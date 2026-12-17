(() => {
const cfg = window.ELALMY_CONFIG || {};
const ready = cfg.SUPABASE_URL && !cfg.SUPABASE_URL.includes("YOUR-") && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_ANON_KEY.includes("YOUR_");
const db = ready && window.supabase ? window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY) : null;
let products=[], user=null, isAdmin=false, selectedCategory="all", signup=false;
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>Number(n||0)===0?"مجاني":`${Number(n).toFixed(2)} ج.م`;
const categoryName=c=>({windows:"برامج الكمبيوتر",android:"تطبيقات أندرويد",code:"أكواد برمجية",web:"مشاريع ويب"}[c]||"منتج رقمي");
function toast(s){$("toast").textContent=s;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2800)}
function modal(id,show=true){$(id).classList.toggle("hidden",!show)}
function needConfig(){if(!db){toast("اربط الموقع بمشروع Supabase أولاً — راجع ملف README");return false}return true}
async function init(){
 $("year").textContent=new Date().getFullYear();
 if(!db){$("productGrid").innerHTML='<div class="loading">المتجر جاهز للتشغيل — اربط Supabase من ملف config.js لعرض المنتجات.</div>';return}
 const {data:{session}}=await db.auth.getSession();user=session?.user||null;
 db.auth.onAuthStateChange(async(_e,s)=>{user=s?.user||null;await checkAdmin();renderHeader();});
 await checkAdmin();renderHeader();await loadProducts();
}
async function checkAdmin(){isAdmin=false;if(user){const {data}=await db.from("user_roles").select("role").eq("user_id",user.id).maybeSingle();isAdmin=data?.role==="admin"}}
function renderHeader(){
 $("accountBtn").textContent=user?"حسابي / طلباتي":"دخول / حساب";
 $("adminBtn").classList.toggle("hidden",!isAdmin);
 $("accountBtn").onclick=()=>user?openOrders():modal("authModal");
}
async function loadProducts(){
 const {data,error}=await db.from("products").select("*").eq("active",true).order("created_at",{ascending:false});
 if(error){$("productGrid").innerHTML='<div class="loading">تعذر تحميل المنتجات. راجع إعداد قاعدة البيانات.</div>';return}
 products=data||[];renderProducts();
}
function renderProducts(){
 const q=$("searchInput").value.trim().toLowerCase();
 const list=products.filter(p=>(selectedCategory==="all"||p.category===selectedCategory)&&(`${p.name} ${p.description} ${p.category}`).toLowerCase().includes(q));
 $("productGrid").innerHTML=list.map(p=>`<article class="product-card"><div class="product-cover">${p.image_url?`<img src="${esc(p.image_url)}" alt="${esc(p.name)}">`:`<span class="cover-placeholder">${p.category==="code"?"{ }":p.category==="android"?"◈":p.category==="web"?"⌘":"▣"}</span>`}<span class="product-tag">${p.price>0?"مدفوع":"مجاني"}</span></div><div class="product-body"><div class="product-meta"><span>${esc(categoryName(p.category))}</span><span>⬇ ${Number(p.downloads||0)}</span></div><h3>${esc(p.name)}</h3><p>${esc(p.description||"منتج رقمي من ELALMY STORE")}</p><div class="product-bottom"><span class="price ${p.price===0?"free":""}">${money(p.price)}</span><button class="details-btn" data-product="${p.id}">التفاصيل ←</button></div></div></article>`).join("");
 $("emptyState").classList.toggle("hidden",list.length>0);
 document.querySelectorAll("[data-product]").forEach(b=>b.onclick=()=>showProduct(b.dataset.product));
}
function showProduct(id){
 const p=products.find(x=>x.id===id);if(!p)return;
 $("productDetail").innerHTML=`<span class="eyebrow">${esc(categoryName(p.category))}</span><h2>${esc(p.name)}</h2><div class="detail-cover">${p.image_url?`<img style="width:100%;height:100%;object-fit:cover;border-radius:10px" src="${esc(p.image_url)}">`:"✦"}</div><p class="detail-desc">${esc(p.description||"")}</p><p class="price">${money(p.price)}</p><div class="detail-actions">${p.price>0?`<button class="btn btn-green" id="buyBtn">اطلب شراء المنتج</button>`:`<button class="btn btn-green" id="downloadBtn">تحميل مجاني ↓</button>`}<button class="btn btn-outline" id="closeDetail">إغلاق</button></div>`;
 modal("productModal");$("closeDetail").onclick=()=>modal("productModal");
 if(p.price>0)$("buyBtn").onclick=()=>createOrder(p);
 else $("downloadBtn").onclick=()=>downloadProduct(p);
}
async function downloadProduct(p){
 if(!needConfig())return;if(!user){modal("productModal",false);modal("authModal");toast("سجل الدخول أولاً لتحميل المنتج");return}
 const {data:{session}}=await db.auth.getSession();
 const r=await fetch(`${cfg.SUPABASE_URL}/functions/v1/download-product`,{method:"POST",headers:{Authorization:`Bearer ${session.access_token}`,"Content-Type":"application/json",apikey:cfg.SUPABASE_ANON_KEY},body:JSON.stringify({product_id:p.id})});
 const out=await r.json();if(!r.ok){toast(out.error||"تعذر إنشاء رابط التحميل");return}
 await db.from("products").update({downloads:(p.downloads||0)+1}).eq("id",p.id);
 window.location.href=out.url;toast("بدأ التحميل");
}
async function createOrder(p){
 if(!needConfig())return;if(!user){modal("productModal",false);modal("authModal");toast("سجل الدخول أولاً لإرسال طلب الشراء");return}
 const {error}=await db.from("orders").insert({user_id:user.id,product_id:p.id,status:"pending"});
 if(error){toast("تعذر إرسال الطلب: "+error.message);return}
 const msg=`مرحباً، أريد شراء: ${p.name} بسعر ${p.price} ج.م. البريد: ${user.email}`;
 if(cfg.WHATSAPP_NUMBER){window.open(`https://wa.me/${cfg.WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`,"_blank")}
 modal("productModal",false);toast("تم تسجيل طلبك. أكمل التواصل لتأكيد الدفع."); 
}
async function openOrders(){
 if(!needConfig())return;
 const {data,error}=await db.from("orders").select("id,status,created_at,products(name,price,id)").order("created_at",{ascending:false});
 $("ordersList").innerHTML=error?"تعذر تحميل الطلبات":(data||[]).map(o=>`<div class="order-row"><div><b>${esc(o.products?.name||"منتج")}</b><small>${new Date(o.created_at).toLocaleDateString("ar-EG")}</small></div><div>${o.status==="approved"?`<button class="details-btn" data-approved="${o.products?.id}">تنزيل</button>`:o.status==="pending"?'<span>قيد المراجعة</span>':'<span>مرفوض</span>'}</div></div>`).join("")||'<p class="muted">لا توجد طلبات حتى الآن.</p>';
 modal("ordersModal");document.querySelectorAll("[data-approved]").forEach(b=>b.onclick=()=>{const p=products.find(x=>x.id===b.dataset.approved);if(p)downloadProduct(p)});
}
$("authForm").onsubmit=async e=>{e.preventDefault();if(!needConfig())return;const email=$("authEmail").value,password=$("authPassword").value;$("authMessage").textContent="جارٍ التنفيذ...";
 const result=signup?await db.auth.signUp({email,password}):await db.auth.signInWithPassword({email,password});
 if(result.error){$("authMessage").textContent=result.error.message;return}
 $("authMessage").textContent=signup?"تم إنشاء الحساب. تحقق من بريدك إذا طُلب منك ذلك.":"تم تسجيل الدخول";if(!signup){user=result.data.user;await checkAdmin();renderHeader();modal("authModal",false);await loadProducts()}};
$("toggleAuth").onclick=()=>{signup=!signup;$("authTitle").textContent=signup?"إنشاء حساب جديد":"تسجيل الدخول";$("authSubmit").textContent=signup?"إنشاء الحساب":"دخول";$("toggleAuth").textContent=signup?"لديك حساب؟ سجل الدخول":"إنشاء حساب جديد"};
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>modal(b.dataset.close,false));
$("searchInput").oninput=renderProducts;
document.querySelectorAll(".category-card").forEach(b=>b.onclick=()=>{document.querySelectorAll(".category-card").forEach(x=>x.classList.remove("active"));b.classList.add("active");selectedCategory=b.dataset.category;renderProducts()});
$("menuBtn").onclick=()=>document.querySelector(".topbar nav").classList.toggle("open");
$("adminBtn").onclick=()=>{if(isAdmin)location.href="admin.html"};
init();
})();