// Netlify Edge Function: يحوّل نص «اقرأ بالعربية» إلى صوت عبر ElevenLabs.
// المفتاح لا يصل إلى المتصفح أبدًا: يُقرأ من متغيرات Netlify: ELEVENLABS_API_KEY (وELEVENLABS_VOICE_ID اختياري).
// لا يولّد الصوت إلا عضو في فريق التطبيق (المسؤول الرئيسي أو من في مجموعة admins)، ثم يُحفظ في Firestore ويستمع إليه الطلاب دون تكلفة إضافية.
const PROJECT = "million-24476";
const FB_KEY = "AIzaSyCiX3q15SBKNenNUsbto5B-Hd7UIG-iBCA";
const ROOT_ADMINS = ["mhamor@jawatha.edu.sa"];
const j = (o, s = 200) => new Response(JSON.stringify(o), {status:s, headers:{"content-type":"application/json; charset=utf-8"}});

async function teamMember(token) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_KEY}`, {method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({idToken:token})});
  if (!r.ok) return null;
  const u = ((await r.json()).users || [])[0]; const email = String(u && u.email || "").toLowerCase();
  if (!email) return null;
  if (ROOT_ADMINS.includes(email)) return email;
  const d = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/admins/${encodeURIComponent(email)}`, {headers:{authorization:"Bearer " + token}});
  return d.ok ? email : null;
}

export default async (req) => {
  if (req.method !== "POST") return j({error:"method"}, 405);
  const key = Netlify.env.get("ELEVENLABS_API_KEY");
  if (!key) return j({error:"no_key"}, 503);
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return j({error:"auth"}, 401);
  let who = null; try { who = await teamMember(token); } catch (e) { who = null; }
  if (!who) return j({error:"auth"}, 403);
  let b; try { b = await req.json(); } catch (e) { return j({error:"bad_json"}, 400); }
  const text = String(b.text || "").replace(/\s+/g, " ").trim();
  if (text.length < 10 || text.length > 3000) return j({error:"bad_text"}, 400);
  const voice = Netlify.env.get("ELEVENLABS_VOICE_ID") || "JBFqnCBsd6RMkjVDRZzb";
  const model = Netlify.env.get("ELEVENLABS_MODEL") || "eleven_multilingual_v2";
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_22050_32`, {
    method:"POST", headers:{"xi-api-key":key, "content-type":"application/json", accept:"audio/mpeg"},
    body:JSON.stringify({text, model_id:model, voice_settings:{stability:0.55, similarity_boost:0.75}})});
  if (!r.ok) return j({error:"tts", status:r.status, detail:(await r.text()).slice(0, 300)}, 502);
  return new Response(r.body, {headers:{"content-type":"audio/mpeg", "cache-control":"no-store"}});
};
export const config = {path:"/api/tts"};
