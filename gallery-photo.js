/* Display only the photographic portion of the original treatment cards.
 * Keep the original images intact and retain a clean, full-size photo link. */
document.querySelectorAll('.gallery-photo-only').forEach(link => {
  const img = link.querySelector('img');
  const crop = () => {
    if (!img.naturalWidth || !img.naturalHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = Math.min(img.naturalHeight, Number(link.dataset.photoHeight));
    const ctx = canvas.getContext('2d');
    if (!ctx || !canvas.height) return;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      link.href = url;
      img.src = url;
      link.classList.add('gallery-crop-ready');
    }, 'image/jpeg', 0.96);
  };
  if (img.complete) crop();
  else img.addEventListener('load', crop, { once: true });
});
