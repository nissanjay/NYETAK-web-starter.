export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method tidak diizinkan." });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: "API key belum dipasang di Vercel Environment Variables." });
  try {
    const { image, mimeType } = req.body || {};
    if (!image || !mimeType || !/^image\/(png|jpeg|webp)$/.test(mimeType)) {
      return res.status(400).json({ error: "Unggah gambar PNG, JPEG, atau WebP terlebih dahulu." });
    }
    if (image.length > 6_000_000) return res.status(413).json({ error: "Gambar terlalu besar. Coba gambar di bawah 4 MB." });
    const prompt = "Jelaskan isi gambar dalam bahasa Indonesia sebagai satu deskripsi yang langsung dimulai dengan subjek, tanpa kalimat pembuka. Setelah subjek, tambahkan tepat frasa (gambar referensi). Jelaskan pakaian, pose, aktivitas, ekspresi, objek, latar, pencahayaan, dan suasana. DILARANG menyebut atau menebak etnis, ras, warna kulit sebagai identitas, rambut, gaya rambut, warna rambut, kumis, janggut, bulu wajah, atau mendeskripsikan wajah/kepala. Ekspresi boleh disebut. Jangan mengarang detail yang tidak terlihat.";
    const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ inline_data: { mime_type: mimeType, data: image } }, { text: prompt }] }] })
    });
    const data = await upstream.json();
    if (!upstream.ok) return res.status(upstream.status).json({ error: data.error?.message || "Gemini gagal memproses gambar." });
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
    if (!text) return res.status(502).json({ error: "Gemini tidak mengembalikan deskripsi teks." });
    return res.status(200).json({ text });
  } catch (err) {
    return res.status(500).json({ error: "Terjadi kesalahan saat membuat deskripsi." });
  }
}