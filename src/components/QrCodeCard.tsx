import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Check, Download, Printer } from 'lucide-react';

interface QrCodeCardProps {
  title: string;
  subtitle: string;
  url: string;
  codeLabel?: string;
  codeValue?: string;
  downloadFileName: string;
  helperNote: string;
  accent?: 'green' | 'neutral';
}

export const QrCodeCard: React.FC<QrCodeCardProps> = ({
  title,
  subtitle,
  url,
  codeLabel,
  codeValue,
  downloadFileName,
  helperNote,
  accent = 'green',
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, {
      width: 320,
      margin: 2,
      color: {
        dark: accent === 'green' ? '#14532d' : '#0f2117',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    })
      .then((res) => {
        if (active) setDataUrl(res);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [url, accent]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeValue || url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = downloadFileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="bg-white border border-[#DFE7E2] rounded-2xl p-6 flex flex-col gap-5 print-only-area">
      <div>
        <h3 className="text-lg font-bold text-[#0F2117]">{title}</h3>
        <p className="text-sm text-[#4C6256] mt-1">{subtitle}</p>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="w-48 h-48 shrink-0 rounded-xl border border-[#DFE7E2] bg-white p-2 flex items-center justify-center">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt={`${title} QR code`}
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="text-xs text-[#4C6256] text-center px-2">Generating QR code...</div>
          )}
        </div>

        <div className="flex-1 min-w-0 w-full space-y-4">
          {codeLabel && codeValue && (
            <div className="bg-[#F7FAF8] border border-[#DFE7E2] rounded-xl p-4">
              <div className="text-xs text-[#4C6256]">{codeLabel}</div>
              <div className="mt-1 flex items-center justify-between gap-3">
                <span className="font-mono text-2xl font-semibold text-[#14532D] tracking-wide tabular-nums">
                  {codeValue}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-[#15803D] bg-white border border-[#DFE7E2] rounded-lg hover:bg-[#EFFAF3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          )}

          <div>
            <div className="text-xs text-[#4C6256] mb-1">Encoded Destination URL</div>
            <div className="font-mono text-xs text-[#0F2117] bg-[#F7FAF8] border border-[#DFE7E2] rounded-lg px-3 py-2 break-all">
              {url}
            </div>
          </div>

          <p className="text-xs text-[#4C6256] leading-relaxed">{helperNote}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#DFE7E2] no-print">
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] rounded-lg hover:bg-[#166534] transition-colors whitespace-nowrap cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Download PNG
        </button>
        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0F2117] bg-white border border-[#DFE7E2] rounded-lg hover:bg-[#F7FAF8] transition-colors whitespace-nowrap cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          Print Poster
        </button>
        {!codeValue && (
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[#15803D] bg-white border border-[#DFE7E2] rounded-lg hover:bg-[#EFFAF3] transition-colors whitespace-nowrap cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Link Copied' : 'Copy Link'}
          </button>
        )}
      </div>
    </div>
  );
};
