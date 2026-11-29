import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export default function LocalQrCode({
  value,
  size = 160,
  alt = 'QR Code',
  className = 'w-40 h-40 object-contain rounded-lg bg-white p-1',
}) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!value) {
      setDataUrl('');
      return () => { cancelled = true; };
    }
    QRCode.toDataURL(String(value), {
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className={`flex items-center justify-center bg-white text-[11px] text-slate-400 ${className}`}
        style={{ width: size, height: size }}
      >
        Generating QR...
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={alt}
      width={size}
      height={size}
      decoding="async"
      className={className}
    />
  );
}
