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
    const input = [];
    if (image && mimeType && /^image\/(png|jpeg|webp)$/.test(mimeType)) input.push({ type: "image", mime_type: mimeType, data: image });
    input.push({ type: "text", text: instruction });
    const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gemini-3.1-flash-image",
        input,
        response_format: { type: "image", aspect_ratio: comic ? (format === "Comic page" ? "3:4" : "9:16") : "1:1", image_size: "1K" }
      })
    });
    const data = await upstream.json();
    if (!upstream.ok) return res.status(upstream.status).json({ error: data.error?.message || "Model gambar gagal memproses permintaan." });
    let generated = data.output_image?.data;
    let mime = data.output_image?.mime_type || "image/png";
    if (!generated) {
      for (const step of data.steps || []) {
        for (const part of step.content || []) {
          if (part.type === "image" && part.data) { generated = part.data; mime = part.mime_type || mime; break; }
        }
        if (generated) break;
      }
    }
    if (!generated) return res.status(502).json({ error: "Model selesai tetapi tidak mengembalikan gambar. Coba lagi." });
    return res.status(200).json({ image: generated, mimeType: mime });
  } catch (err) {
    return res.status(500).json({ error: "Terjadi kesalahan saat membuat gambar." });
  }
}