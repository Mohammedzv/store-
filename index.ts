import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "يجب تسجيل الدخول أولاً" }, 401);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return json({ error: "جلسة الدخول غير صالحة" }, 401);

  const body = await req.json().catch(() => ({}));
  if (!body.product_id) return json({ error: "رقم المنتج مطلوب" }, 400);

  const { data: product, error: productError } = await supabase
    .from("products").select("id,file_path,price,active").eq("id", body.product_id).eq("active", true).single();

  if (productError || !product) return json({ error: "المنتج غير موجود" }, 404);

  if (Number(product.price) > 0) {
    const { data: order } = await supabase.from("orders").select("id")
      .eq("user_id", userData.user.id).eq("product_id", product.id).eq("status", "approved").maybeSingle();
    if (!order) return json({ error: "المنتج مدفوع. يلزم اعتماد طلب الشراء قبل التنزيل." }, 403);
  }

  const { data: signed, error: signError } = await supabase.storage
    .from("product-files").createSignedUrl(product.file_path, 90);

  if (signError || !signed?.signedUrl) return json({ error: "تعذر إنشاء رابط التحميل" }, 500);
  return json({ url: signed.signedUrl });
});