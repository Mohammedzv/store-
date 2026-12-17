(() => {
const cfg=window.ELALMY_CONFIG||{},ready=cfg.SUPABASE_URL&&!cfg.SUPABASE_URL.includes("YOUR-")&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_ANON_KEY.includes("YOUR_");
const db=ready&&window.supabase?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null,$=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function toast(s){$("toast").textContent=s;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),3000)}
async function start(){
 if(!db){warn("أضف بيانات Supabase في config.js أولاً.");return}
 const {data:{session}}=await db.auth.getSession();
 if(!session){warn("يجب تسجيل الدخول من صفحة المتجر أولاً، ثم فتح لوحة التحكم.");return}
 const {data:role}=await db.from("user_roles").select("role").eq("user_id",session.user.id).maybeSingle();
 if(role?.role!=="admin"){warn("هذا الحساب ليس لديه صلاحية مدير. أضف user_id في جدول user_roles حسب تعليمات README.");return}
 await refresh();
}
function warn(s){$("adminWarning").classList.remove("hidden");$("adminWarning").innerHTML=`<b>تنبيه</b><p>${esc(s)}</p><a class="btn btn-green" href="index.html">العودة للمتجر</a>`;document.querySelectorAll(".admin-panel:not(#adminWarning)").forEach(x=>x.classList.add("hidden"))}
async function refresh(){await loadProducts();await loadOrders()}
async function loadProducts(){const {data,error}=await db.from("products").select("*").order("created_at",{ascending:false});$("adminProducts").innerHTML=error?esc(error.message):(data||[]).map(p=>`<div class="admin-row"><div><b>${esc(p.name)}</b><small>${p.price?Number(p.price)+" ج.م":"مجاني"} · ${esc(p.category)} · ${p.active?"منشور":"مخفي"}</small></div><div class="admin-actions"><button class="btn btn-outline tiny" data-toggle="${p.id}" data-active="${p.active}">${p.active?"إخفاء":"نشر"}</button><button class="btn danger tiny" data-delete="${p.id}">حذف</button></div></div>`).join("")||"لا توجد منتجات";
 document.querySelectorAll("[data-toggle]").forEach(b=>b.onclick=async()=>{await db.from("products").update({active:b.dataset.active!=="true"}).eq("id",b.dataset.toggle);refresh()});
 document.querySelectorAll("[data-delete]").forEach(b=>b.onclick=async()=>{if(!confirm("هل تريد حذف المنتج؟"))return;const p=data.find(x=>x.id===b.dataset.delete);if(p?.file_path)await db.storage.from("product-files").remove([p.file_path]);if(p?.image_path)await db.storage.from("product-images").remove([p.image_path]);const {error}=await db.from("products").delete().eq("id",b.dataset.delete);toast(error?.message||"تم الحذف");refresh()});
}
async function loadOrders(){const {data,error}=await db.from("orders").select("id,status,created_at,products(name,price),user_id").order("created_at",{ascending:false});$("adminOrders").innerHTML=error?esc(error.message):(data||[]).map(o=>`<div class="admin-row"><div><b>${esc(o.products?.name||"منتج")}</b><small>${esc(o.user_id)} · ${o.products?.price||0} ج.م · ${new Date(o.created_at).toLocaleDateString("ar-EG")}</small></div><div class="admin-actions"><span>${esc(o.status)}</span>${o.status==="pending"?`<button class="btn btn-green tiny" data-approve="${o.id}">موافقة</button><button class="btn danger tiny" data-reject="${o.id}">رفض</button>`:""}</div></div>`).join("")||"لا توجد طلبات";
 document.querySelectorAll("[data-approve]").forEach(b=>b.onclick=()=>setOrder(b.dataset.approve,"approved"));document.querySelectorAll("[data-reject]").forEach(b=>b.onclick=()=>setOrder(b.dataset.reject,"rejected"))}
async function setOrder(id,status){const {error}=await db.from("orders").update({status}).eq("id",id);toast(error?.message||"تم تحديث الطلب");loadOrders()}
$("productForm").onsubmit=async e=>{e.preventDefault();const file=$("pFile").files[0];if(!file)return toast("اختر ملف المنتج");if(file.size>50*1024*1024)return toast("الحد الأقصى 50MB في الخطة المجانية");
 const id=crypto.randomUUID(),ext=file.name.split(".").pop().replace(/[^a-zA-Z0-9]/g,"").toLowerCase()||"bin",path=`${id}.${ext}`;
 toast("جارٍ رفع الملف...");
 let {error}=await db.storage.from("product-files").upload(path,file,{upsert:false});if(error)return toast("فشل رفع الملف: "+error.message);
 let image_url=null,image_path=null;const img=$("pImage").files[0];if(img){image_path=`${id}-${img.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;const r=await db.storage.from("product-images").upload(image_path,img);if(r.error){await db.storage.from("product-files").remove([path]);return toast("فشل رفع الصورة: "+r.error.message)}const pub=db.storage.from("product-images").getPublicUrl(image_path);image_url=pub.data.publicUrl}
 const payload={name:$("pName").value.trim(),category:$("pCategory").value,price:Number($("pPrice").value),description:$("pDescription").value.trim(),file_path:path,file_name:file.name,image_url,image_path,active:true};
 const res=await db.from("products").insert(payload);if(res.error){await db.storage.from("product-files").remove([path]);return toast("تعذر حفظ المنتج: "+res.error.message)}
 $("productForm").reset();toast("تم نشر المنتج بنجاح");refresh();
};
$("logoutBtn").onclick=async()=>{if(db)await db.auth.signOut();location.href="index.html"};
start();
})();