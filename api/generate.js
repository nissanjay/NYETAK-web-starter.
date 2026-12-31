export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method tidak diizinkan." });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: "API key belum dipasang di Vercel Environment Variables." });
  try {
    const { image, mimeType, prompt, style, comic, format, mode, story } = req.body || {};
    const instruction = comic
      ? `Create ONE original four-panel action manhwa/comic image. Exactly four clearly separated panels in reading order. Format: ${format || "vertical webtoon"}. Story mode: ${mode || "Action / Fighting"}. Story instructions: ${story || prompt || "Two original fighters face off, then a short dramatic exchange."}. Keep the same original characters, outfits, body proportions, and visual identity in all four panels. Dynamic cinematic action, expressive poses, clean panel borders, coherent sequential storytelling. Invent original characters and settings; do not copy existing copyrighted characters or panels. No logos, no watermark.`
      : `Create or edit an image using the supplied reference image as guidance. Visual style: ${style || "Manhwa"}. Additional direction: ${prompt}. Preserve relevant identity and composition cues from the reference where appropriate. Produce a polished image, no watermark.`;
    if (!comic && (!image || !prompt?.trim())) return res.status(400).json({ error: "Untuk generator biasa, gambar referensi dan prompt wajib diisi." });
    if (comic && !story?.trim() && !prompt?.trim()) return res.status(400).json({ error: "Isi arahan cerita komik terlebih dahulu." });
    if (image && image.length > 6_000_000) return res.status(413).json({ error: "Gambar terlalu besar. Coba gambar di bawah 4 MB." });
    const parts = [];
    if (image && mimeType && /^image\/(png|jpeg|webp)$/.test(mimeType)) parts.push({ inline_data: { mime_type: mimeType, data: image } });
    parts.push({ text: instruction });
    const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-image:generateContent", {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          imageConfig: { aspectRatio: comic ? (format === "Comic page" ? "3:4" : "9:16") : "1:1", imageSize: "1K" }
        }
      })
    });
    const data = await upstream.json();
    if (!upstream.ok) return res.status(upstream.status).json({ error: data.error?.message || "Model gambar gagal memproses permintaan." });
    const partsOut = data.candidates?.[0]?.content?.parts || [];
    const output = partsOut.find(p => p.inlineData?.data || p.inline_data?.data);
    const generated = output?.inlineData?.data || output?.inline_data?.data;
    const mime = output?.inlineData?.mimeType || output?.inline_data?.mime_type || "image/png";
    if (!generated) return res.status(502).json({ error: "Model selesai tetapi tidak mengembalikan gambar. Coba lagi." });
    return res.status(200).json({ image: generated, mimeType: mime });
  } catch (err) {
    return res.status(500).json({ error: "Terjadi kesalahan saat membuat gambar." });
  }
}